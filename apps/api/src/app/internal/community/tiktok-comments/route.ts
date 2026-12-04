import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { CommunityHubService } from '@/modules/community/hub';
import { processReceivedCommunityMessages } from '@/modules/community/service';

interface IncomingTikTokComment {
  commentKey: string;
  videoUrl: string;
  videoTitle?: string;
  authorName: string;
  authorHandle?: string;
  text: string;
  alreadyReplied?: boolean;
}

/**
 * Called by the worker's TikTokCommentWatcher when new TikTok comments are observed,
 * or directly by automation scripts to ingest & process TikTok comments immediately.
 */
export async function POST(req: NextRequest) {
  const token = process.env.AUTOMATION_INTERNAL_TOKEN;
  const actual = Buffer.from(req.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${token}`);
  if (!token || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { comments?: unknown };
  const preScannedComments: IncomingTikTokComment[] = Array.isArray(body.comments)
    ? body.comments.filter(
        (c): c is IncomingTikTokComment =>
          Boolean(c) &&
          typeof (c as IncomingTikTokComment).commentKey === 'string' &&
          typeof (c as IncomingTikTokComment).text === 'string',
      )
    : [];

  const workspaces = (
    await pool.query<{
      workspace_id: string;
      actor_id: string | null;
      snapshot_id: string | null;
    }>(
      `SELECT a.workspace_id, a.actor_id, k.snapshot_id
         FROM agent_automation a
         LEFT JOIN community_hub_settings s ON s.workspace_id = a.workspace_id
         LEFT JOIN knowledge_contexts k ON k.workspace_id = a.workspace_id AND k.current
        WHERE a.enabled = TRUE AND COALESCE(s.auto_reply_comments, TRUE) = TRUE
        LIMIT 25`,
    )
  ).rows;

  const service = new CommunityHubService(pool);
  const results: Array<Record<string, unknown>> = [];
  for (const ws of workspaces) {
    const entry: Record<string, unknown> = { workspace_id: ws.workspace_id };
    try {
      const scan = await service.syncTikTokComments(ws.workspace_id, {
        preScannedComments: preScannedComments.length > 0 ? preScannedComments : undefined,
      });
      entry.ingested = scan.ingested;
      entry.scanned_comments = scan.scanned_comments;
      if (scan.error) entry.error = scan.error;

      if (ws.actor_id && ws.snapshot_id) {
        entry.queued_rag = await processReceivedCommunityMessages(
          pool,
          ws.workspace_id,
          ws.actor_id,
          ws.snapshot_id,
          15,
        );
      } else if (scan.ingested > 0) {
        const direct = await service.dispatchPendingCommentReplies(ws.workspace_id, { maxBatch: 10 });
        entry.direct_replied = direct.replies_sent;
      }
    } catch (error) {
      entry.error = (error as Error).message;
    }
    results.push(entry);
  }

  return NextResponse.json({ results });
}
