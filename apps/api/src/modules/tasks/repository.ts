import pool, { query, withTransaction } from "../../lib/db";
import { CreateWorkflowTaskInput, UpdateTaskStatusInput, CreateArtifactInput, UpdateArtifactInput } from "./schemas";
import { propagateUpstreamTaskFailure } from "./dag";
import { AppError } from "../../lib/errors";
import { canonicalJson, sha256Hex } from "../../lib/hash";

export interface WorkflowTaskRow {
  id: string;
  workspace_id: string;
  campaign_id?: string | null;
  role: string;
  operation: string;
  status: string;
  priority: number;
  input_version: number;
  context_snapshot_id?: string | null;
  payload: Record<string, any>;
  result_ref?: string | null;
  error_details?: Record<string, any> | null;
  error?: Record<string, any> | null;
  retry_count: number;
  max_retries: number;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
  dependencies?: string[];
}

export function mapTaskRow(row: any): WorkflowTaskRow {
  if (!row) return row;
  return {
    ...row,
    error: row.error_details ?? null,
  };
}

async function enqueueReadyDependents(
  client: { query: (sql: string, params?: any[]) => Promise<any> },
  workspaceId: string,
  completedTaskId?: string,
  candidateTaskId?: string,
) {
  const children = (await client.query(
    `SELECT t.*
       FROM workflow_tasks t
      WHERE t.workspace_id=$1
        AND t.status='pending'
        AND ($2::uuid IS NULL OR EXISTS (
          SELECT 1 FROM task_dependencies edge
           WHERE edge.task_id=t.id AND edge.depends_on_task_id=$2::uuid
        ))
        AND ($3::uuid IS NULL OR t.id=$3::uuid)
        AND NOT EXISTS (
          SELECT 1
            FROM task_dependencies edge
            JOIN workflow_tasks parent ON parent.id=edge.depends_on_task_id
           WHERE edge.task_id=t.id AND parent.status<>'completed'
        )
      FOR UPDATE`,
    [workspaceId, completedTaskId ?? null, candidateTaskId ?? null],
  )).rows;

  for (const child of children) {
    await client.query(
      `UPDATE workflow_tasks SET status='queued', updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 AND status='pending'`,
      [workspaceId, child.id],
    );
    await client.query(
      `INSERT INTO plan_task_outbox(workspace_id, task_id, input_version, operation)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (task_id, input_version) DO NOTHING`,
      [workspaceId, child.id, child.input_version, child.operation],
    );
  }
  return children.map((child: { id: string }) => child.id);
}

export interface ContentArtifactRow {
  id: string;
  workspace_id: string;
  task_id?: string | null;
  version: number;
  content_hash: string;
  context_snapshot_id?: string | null;
  role: string;
  operation: string;
  artifact_type: string;
  title: string;
  storage: string;
  payload: Record<string, any>;
  evidence: any[];
  created_at: string;
}

export async function createTaskWithDependencies(
  workspaceId: string,
  input: CreateWorkflowTaskInput,
  options: { enqueue?: boolean } = {},
): Promise<WorkflowTaskRow> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Tạo task chính trong bảng workflow_tasks
    const taskSql = `
      INSERT INTO workflow_tasks (
        workspace_id, campaign_id, role, operation, priority, 
        input_version, context_snapshot_id, payload
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;
    const taskRes = await client.query(taskSql, [
      workspaceId,
      input.campaign_id || null,
      input.role,
      input.operation,
      input.priority,
      input.input_version,
      input.context_snapshot_id || null,
      JSON.stringify(input.payload || {}),
    ]);

    const createdTask = taskRes.rows[0];

    // 2. Thêm các dependencies nếu có
    if (input.dependencies && input.dependencies.length > 0) {
      for (const depId of input.dependencies) {
        await client.query(
          `INSERT INTO task_dependencies (task_id, depends_on_task_id, workspace_id)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [createdTask.id, depId, workspaceId]
        );
      }
    }

    // Keep task creation and first dispatch in one transaction. Without this
    // insert a task could be visible as queued while no durable worker work
    // existed for it (the exact symptom seen in the Workflows screen).
    if (options.enqueue && (!input.dependencies || input.dependencies.length === 0)) {
      await client.query(
        `INSERT INTO plan_task_outbox(workspace_id, task_id, input_version, operation)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (task_id, input_version) DO NOTHING`,
        [workspaceId, createdTask.id, input.input_version, input.operation],
      );
      await client.query(
        `UPDATE workflow_tasks SET status='queued', updated_at=NOW()
         WHERE workspace_id=$1 AND id=$2 AND status='pending'`,
        [workspaceId, createdTask.id],
      );
      createdTask.status = "queued";
    } else if (options.enqueue && input.dependencies && input.dependencies.length > 0) {
      // A task can be created after its parents have already completed. In
      // that case it is ready immediately; do not leave it pending forever.
      const ready = await enqueueReadyDependents(client, workspaceId, undefined, createdTask.id);
      if (ready.includes(createdTask.id)) createdTask.status = "queued";
    }

    await client.query("COMMIT");
    createdTask.dependencies = input.dependencies || [];
    return mapTaskRow(createdTask);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listTasks(
  workspaceId: string,
  filters?: { role?: string; status?: string; campaign_id?: string }
): Promise<WorkflowTaskRow[]> {
  let sql = `
    SELECT t.*, 
           COALESCE(
             (SELECT json_agg(td.depends_on_task_id) 
              FROM task_dependencies td 
              WHERE td.task_id = t.id AND td.workspace_id = t.workspace_id), 
             '[]'::json
           ) as dependencies
    FROM workflow_tasks t
    WHERE t.workspace_id = $1
  `;
  const params: any[] = [workspaceId];

  if (filters?.role) {
    params.push(filters.role);
    sql += ` AND t.role = $${params.length}`;
  }

  if (filters?.status) {
    params.push(filters.status);
    sql += ` AND t.status = $${params.length}`;
  }

  if (filters?.campaign_id) {
    params.push(filters.campaign_id);
    sql += ` AND t.campaign_id = $${params.length}`;
  }

  sql += ` ORDER BY t.created_at DESC`;
  const res = await query<WorkflowTaskRow>(sql, params);
  return res.rows.map(mapTaskRow);
}

export async function getTaskById(
  workspaceId: string,
  taskId: string
): Promise<WorkflowTaskRow | null> {
  const sql = `
    SELECT t.*, 
           COALESCE(
             (SELECT json_agg(td.depends_on_task_id) 
              FROM task_dependencies td 
              WHERE td.task_id = t.id AND td.workspace_id = t.workspace_id), 
             '[]'::json
           ) as dependencies
    FROM workflow_tasks t
    WHERE t.workspace_id = $1 AND t.id = $2
  `;
  const res = await query<WorkflowTaskRow>(sql, [workspaceId, taskId]);
  return res.rows[0] ? mapTaskRow(res.rows[0]) : null;
}

export async function updateTaskStatus(
  workspaceId: string,
  taskId: string,
  input: UpdateTaskStatusInput
): Promise<WorkflowTaskRow | null> {
  return withTransaction(async (client) => {
    const isTerminal = input.status === "completed" || input.status === "failed" || input.status === "cancelled";
    const completedAtClause = isTerminal ? ", completed_at = NOW()" : "";
    const startedAtClause = input.status === "running" ? ", started_at = COALESCE(started_at, NOW())" : "";

    const sql = `
      UPDATE workflow_tasks
      SET status = $1,
          result_ref = COALESCE($2, result_ref),
          error_details = COALESCE($3, error_details),
          updated_at = NOW()
          ${completedAtClause}
          ${startedAtClause}
      WHERE workspace_id = $4 AND id = $5
      RETURNING *
    `;
    const res = await client.query<WorkflowTaskRow>(sql, [
      input.status,
      input.result_ref || null,
      input.error_details ? JSON.stringify(input.error_details) : null,
      workspaceId,
      taskId,
    ]);

    const updated = res.rows[0] || null;

    // Nếu task cha bị FAILED hoặc CANCELLED, tự động cascade hủy toàn bộ các task con downstream
    if (updated && (input.status === "failed" || input.status === "cancelled")) {
      await propagateUpstreamTaskFailure(client, workspaceId, taskId, input.status);
    }
    if (updated && input.status === "completed") {
      await enqueueReadyDependents(client, workspaceId, taskId);
    }

    return updated ? mapTaskRow(updated) : null;
  });
}

/**
 * Đưa task failed về queued để worker chạy lại; xóa lỗi cũ, giữ retry_count làm lịch sử.
 * Điều kiện status = 'failed' nằm trong WHERE nên hai request song song chỉ một bên thành công.
 */
export async function requeueFailedTask(
  workspaceId: string,
  taskId: string,
  actorId: string
): Promise<WorkflowTaskRow | null> {
  return withTransaction(async (client) => {
    // AI runs are idempotent per (job_id, input_version): resending the same version
    // returns the stored failure. Plan tasks therefore retry as a new input version.
    const planTask = (await client.query(
      "SELECT 1 FROM plan_task_outbox WHERE workspace_id=$1 AND task_id=$2 LIMIT 1", [workspaceId, taskId]
    )).rowCount === 1;
    const res = await client.query<WorkflowTaskRow>(
      `UPDATE workflow_tasks
       SET status = 'queued', error_details = NULL, started_at = NULL, completed_at = NULL, updated_at = NOW(),
           input_version = input_version + CASE WHEN $3 THEN 1 ELSE 0 END
       WHERE workspace_id = $1 AND id = $2 AND status = 'failed'
       RETURNING *`,
      [workspaceId, taskId, planTask]
    );
    const task = res.rows[0];
    if (!task) return null;
    if (planTask) {
      await client.query(`INSERT INTO plan_task_outbox(workspace_id,task_id,input_version,operation) VALUES($1,$2,$3,$4)
        ON CONFLICT(task_id,input_version) DO NOTHING`, [workspaceId, taskId, task.input_version, task.operation]);
      // What was closed only because this task failed runs again once it succeeds.
      await client.query(
        `UPDATE workflow_tasks SET status='pending', error_details=NULL, completed_at=NULL, updated_at=NOW()
         WHERE workspace_id=$1 AND status='cancelled' AND error_details->>'code'='UPSTREAM_TASK_FAILED'
           AND error_details->>'upstream_task_id'=$2`,
        [workspaceId, taskId]
      );
    }
    await client.query(
      `INSERT INTO audit_events (workspace_id, actor_id, action, entity_type, entity_id, entity_version, details)
       VALUES ($1, $2, 'task.retry_requested', 'workflow_task', $3, $4, $5)`,
      [workspaceId, actorId, taskId, task.input_version, JSON.stringify({ retry_count: task.retry_count })]
    );
    return mapTaskRow(task);
  });
}

export async function createArtifact(
  workspaceId: string,
  input: CreateArtifactInput
): Promise<ContentArtifactRow> {
  // Idempotency: Nếu artifact liên kết với một task_id, kiểm tra xem phiên bản đó đã tồn tại chưa
  if (input.task_id) {
    const existing = await query<ContentArtifactRow>(
      `SELECT * FROM content_artifacts 
       WHERE workspace_id = $1 AND task_id = $2 AND version = $3`,
      [workspaceId, input.task_id, input.version]
    );
    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      // Nếu cùng content_hash -> Idempotent replay, trả về bản ghi hiện có
      if (row.content_hash === input.content_hash) {
        return row;
      }
      // Nếu khác content_hash -> Xung đột phiên bản (kẻ xấu hoặc lỗi đổi dữ liệu mà không tăng version)
      throw new AppError(
        409,
        "ARTIFACT_VERSION_CONFLICT",
        `Artifact for task '${input.task_id}' version ${input.version} already exists with a different content hash`
      );
    }
  }

  const sql = `
    INSERT INTO content_artifacts (
      workspace_id, task_id, version, content_hash, context_snapshot_id,
      role, operation, artifact_type, title, storage, payload, evidence
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING *
  `;
  const res = await query<ContentArtifactRow>(sql, [
    workspaceId,
    input.task_id || null,
    input.version,
    input.content_hash,
    input.context_snapshot_id || null,
    input.role,
    input.operation,
    input.artifact_type,
    input.title,
    input.storage,
    JSON.stringify(input.payload || {}),
    JSON.stringify(input.evidence || []),
  ]);

  return res.rows[0];
}

export async function listArtifacts(
  workspaceId: string,
  filters?: { role?: string; artifact_type?: string }
): Promise<ContentArtifactRow[]> {
  let sql = `SELECT * FROM content_artifacts WHERE workspace_id = $1`;
  const params: any[] = [workspaceId];

  if (filters?.role) {
    params.push(filters.role);
    sql += ` AND role = $${params.length}`;
  }

  if (filters?.artifact_type) {
    params.push(filters.artifact_type);
    sql += ` AND artifact_type = $${params.length}`;
  }

  sql += ` ORDER BY created_at DESC`;
  const res = await query<ContentArtifactRow>(sql, params);
  return res.rows;
}

export async function getArtifactById(
  workspaceId: string,
  artifactId: string
): Promise<ContentArtifactRow | null> {
  const sql = `SELECT * FROM content_artifacts WHERE workspace_id = $1 AND id = $2`;
  const res = await query<ContentArtifactRow>(sql, [workspaceId, artifactId]);
  return res.rows[0] || null;
}

export async function createArtifactRevision(
  workspaceId: string,
  artifactId: string,
  actorId: string,
  updates: UpdateArtifactInput,
  runInTx: typeof withTransaction = withTransaction
): Promise<ContentArtifactRow> {
  return runInTx(async (client) => {
    const existingRes = await client.query<ContentArtifactRow>(
      `SELECT * FROM content_artifacts WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
      [workspaceId, artifactId]
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new AppError(404, "NOT_FOUND", "Artifact not found");
    }

    let nextVersion = Number(current.version) + 1;
    if (current.task_id) {
      const maxRes = await client.query<{ max_ver: number }>(
        `SELECT COALESCE(MAX(version), 0)::int AS max_ver
           FROM content_artifacts WHERE workspace_id = $1 AND task_id = $2`,
        [workspaceId, current.task_id]
      );
      nextVersion = Math.max(nextVersion, (maxRes.rows[0]?.max_ver ?? 0) + 1);
    }

    const title = updates.title?.trim() || current.title;
    const payload = updates.payload ?? current.payload ?? {};
    const evidence = updates.evidence ?? current.evidence ?? [];
    const contentHash = sha256Hex(canonicalJson({ result: payload.result ?? payload, evidence }));

    const insertRes = await client.query<ContentArtifactRow>(
      `INSERT INTO content_artifacts (
        workspace_id, task_id, version, content_hash, context_snapshot_id,
        role, operation, artifact_type, title, storage, payload, evidence
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        workspaceId,
        current.task_id || null,
        nextVersion,
        contentHash,
        current.context_snapshot_id || null,
        current.role,
        current.operation,
        current.artifact_type,
        title,
        current.storage,
        JSON.stringify(payload),
        JSON.stringify(evidence),
      ]
    );
    const revised = insertRes.rows[0];

    await client.query(
      `UPDATE approvals
          SET status = 'revoked',
              invalidated_reason = 'ARTIFACT_EDITED',
              invalidated_at = NOW(),
              updated_at = NOW()
        WHERE workspace_id = $1
          AND target_type = 'artifact'
          AND target_id = $2
          AND status IN ('pending', 'approved')`,
      [workspaceId, artifactId]
    );

    if (current.task_id) {
      await client.query(
        `UPDATE workflow_tasks
            SET result_ref = $2,
                status = CASE WHEN status IN ('completed', 'awaiting_approval') THEN 'awaiting_approval' ELSE status END,
                updated_at = NOW()
          WHERE workspace_id = $1 AND id = $3`,
        [workspaceId, revised.id, current.task_id]
      );
    }

    await client.query(
      `INSERT INTO audit_events (workspace_id, actor_id, action, entity_type, entity_id, entity_version, details)
       VALUES ($1, $2, 'artifact.edited', 'content_artifact', $3, $4, $5)`,
      [workspaceId, actorId, revised.id, nextVersion, JSON.stringify({ previous_artifact_id: artifactId, previous_version: current.version })]
    );

    return revised;
  });
}
