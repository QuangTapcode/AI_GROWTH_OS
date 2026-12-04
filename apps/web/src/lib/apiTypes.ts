/** Kiểu dữ liệu trả về từ API (apps/api), giữ nguyên tên field snake_case của BE. */

export type Role = "owner" | "editor" | "viewer";

export type AgentRole = "research" | "growth_lead" | "seo" | "content" | "community" | "performance";

export type TaskStatus =
  | "pending"
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "awaiting_approval"
  | "cancelled";

export interface LoginResponse {
  access_token: string;
  token_type: "Bearer";
  expires_at: string;
  user: { id: string; email: string; full_name: string; avatar_url: string | null };
}

export interface MeResponse {
  user: { id: string; email: string; full_name: string; avatar_url: string | null; last_login_at: string | null };
  workspaces: Array<{ workspace_id: string; name: string; slug: string; role: Role }>;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  default_language: string;
  created_at: string;
  updated_at: string;
  role?: Role;
}

export interface WorkflowTask {
  id: string;
  workspace_id: string;
  campaign_id: string | null;
  role: AgentRole;
  operation: string;
  status: TaskStatus;
  priority: number;
  input_version: number;
  context_snapshot_id: string | null;
  payload: Record<string, unknown>;
  result_ref: string | null;
  error_details: Record<string, unknown> | null;
  retry_count: number;
  max_retries: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  dependencies: string[];
}

export interface CreateTaskInput {
  role: AgentRole;
  operation: string;
  priority?: number;
  campaign_id?: string | null;
  dependencies?: string[];
  payload?: Record<string, unknown>;
}

export interface ContentArtifact {
  id: string;
  workspace_id: string;
  task_id: string | null;
  version: number;
  content_hash: string;
  context_snapshot_id: string | null;
  role: AgentRole;
  operation: string;
  artifact_type: string;
  title: string;
  storage: "ai_run_store" | "postgres_ledger";
  payload: Record<string, unknown>;
  evidence: Array<Record<string, unknown>>;
  created_at: string;
}

export interface CreateArtifactInput {
  task_id?: string | null;
  version: number;
  content_hash: string;
  role: AgentRole;
  operation: string;
  artifact_type: string;
  title: string;
  storage?: "ai_run_store" | "postgres_ledger";
  payload: Record<string, unknown>;
  evidence: Array<Record<string, unknown>>;
}

export type ApprovalStatus = "pending" | "approved" | "rejected" | "revoked";

export interface Approval {
  id: string;
  workspace_id: string;
  target_type: "source" | "content" | "artifact" | "task" | "campaign";
  target_id: string;
  target_version: number;
  target_hash: string;
  status: ApprovalStatus;
  decision: "approve" | "reject" | "revoke" | null;
  actor_id: string | null;
  actor_role: Role | null;
  review_note: string | null;
  invalidated_reason: string | null;
  invalidated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewApprovalInput {
  decision: "approve" | "reject" | "revoke";
  expected_version: number;
  expected_hash: string;
  review_note?: string | null;
}

export interface Campaign {
  id: string;
  workspace_id: string;
  name: string;
  utm_campaign: string;
  start_date: string | null;
  end_date: string | null;
}

export type MetricAvailability = "available" | "missing" | "partial" | "delayed";

export interface MetricItem {
  timezone?: string;
  metric: string;
  value: number | null;
  availability: MetricAvailability;
  missing_reason: string | null;
  currency?: string;
}

export interface WorkspaceReport {
  workspace_id: string;
  period: { from: string; to: string; timezone: string; currency: string };
  kpis: Record<string, MetricItem>;
  summary: { total_leads: number; available_kpi_count: number; missing_kpi_count: number };
  generated_at: string;
}

export interface MetricSyncResponse {
  from: string;
  to: string;
  points_saved: number;
  results: Array<{
    provider: "ga4" | "gsc" | "meta_ads";
    status: "synced" | "no_data" | "skipped" | "error";
    points: number;
    missing_reason?: string;
    error?: string;
  }>;
}

export interface SystemException {
  id: string;
  workspace_id: string;
  code: string;
  title: string;
  severity: "low" | "medium" | "high" | "critical";
  source_task_id: string | null;
  assigned_owner: string | null;
  status: "open" | "investigating" | "resolved" | "ignored";
  description: string | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface ListResponse<T> {
  items: T[];
}

export interface BusinessProfile {
  id: string;
  workspace_id: string;
  company_name: string;
  website_url: string | null;
  industry: string | null;
  overview: string | null;
  safety_rules: Record<string, boolean> | null;
  target_locations: string[] | null;
  target_audiences: string[] | null;
  products_services: string[] | null;
  brand_voice: string | null;
  brand_guidelines: string | null;
  competitors: string[] | null;
  research_strategy?: {
    version: string;
    status: string;
    topics: Array<{ id: string; title: string; priority: 'high' | 'medium'; journey_stage: string; objective_metrics: string[] }>;
    competitor_references: Array<{ name: string; url: string; lesson: string; status: string }>;
  } | null;
  version: number;
  updated_by: string | null;
  updated_at: string;
}

export type UpdateBusinessProfileInput = Partial<
  Pick<
    BusinessProfile,
    | "company_name"
    | "website_url"
    | "industry"
    | "overview"
    | "brand_voice"
    | "brand_guidelines"
  >
> & {
  expected_version: number;
  target_locations?: string[];
  target_audiences?: string[];
  products_services?: string[];
  competitors?: string[];
};

export interface IntegrationProviderStatus {
  provider: string;
  workspace_id: string;
  status: "not_connected" | "connecting" | "connected" | "error" | "revoked";
  missing_reason: string | null;
  property_ref: string | null;
  scopes: string[];
  capabilities: Array<{ capability: string; status: string }>;
}

export interface IntegrationsResponse {
  providers: IntegrationProviderStatus[];
  publishing: Array<{ channel: string; provider: string; mode: "live" | "manual"; label: string; missing_reason: string | null }>;
}

export interface Channel {
  id: string;
  workspace_id: string;
  platform_name: "website" | "facebook" | "facebook_group" | "tiktok" | "instagram" | "linkedin" | "email";
  channel_identifier: string | null;
  display_name: string | null;
  created_at: string;
  publish_mode: "live" | "manual";
}

export interface PublishingJob {
  id: string;
  workspace_id: string;
  content_id: string;
  channel_id: string;
  artifact_id: string | null;
  approval_id: string | null;
  scheduled_for: string;
  published_at: string | null;
  status: "scheduled" | "publishing" | "published" | "cancelled" | "failed";
  mode: "live" | "manual";
  utm_url: string | null;
  external_post_id: string | null;
  error_message: string | null;
  media_url?: string | null;
  media_type?: string | null;
  custom_caption?: string | null;
  tiktok_video_id?: string | null;
  created_by: string | null;
  created_at: string;
  content_title: string;
  artifact_version: number | null;
  platform_name: string;
  channel_name: string | null;
}

export type TikTokPrivacyLevel =
  | "SELF_ONLY"
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR";

export type TikTokAuthMode = "oauth" | "browser_session" | "both" | "none";

export interface TikTokConnectionSummary {
  connected: boolean;
  expired: boolean;
  open_id: string | null;
  display_name: string | null;
  avatar_url: string | null;
  scopes: string[];
  expires_at: string | null;
  refresh_expires_at: string | null;
  sandbox_privacy_default: TikTokPrivacyLevel;
  auth_mode?: TikTokAuthMode;
  oauth_configured?: boolean;
  browser_session_connected?: boolean;
  browser_session_updated_at?: string | null;
  browser_account_mask?: string | null;
}

export interface TikTokBotActionResponse {
  ok: boolean;
  action: string;
  connected?: boolean;
  isLoggedIn?: boolean;
  accountHandle?: string;
  accountMask?: string;
  sessionUpdatedAt?: string | null;
  summary?: TikTokConnectionSummary;
  scannedCount?: number;
  inserted?: number;
  autoReplied?: number;
  replyErrors?: number;
  message?: string;
  errorCode?: string;
  comments?: Array<{
    commentKey: string;
    videoUrl: string;
    videoTitle?: string;
    authorName: string;
    authorHandle?: string;
    text: string;
    alreadyReplied?: boolean;
  }>;
}

export interface TikTokVideo {
  id: string;
  workspace_id: string;
  title: string;
  caption: string;
  hashtags: string[];
  source_artifact_id: string | null;
  video_source_type: "file_upload" | "url";
  file_name?: string | null;
  has_local_file?: boolean;
  file_size_bytes: number | null;
  media_url: string | null;
  privacy_level: TikTokPrivacyLevel | string;
  is_aigc: boolean;
  status: "ready" | "scheduled" | "publishing" | "published" | "failed" | string;
  artifact_id: string | null;
  publishing_job_id: string | null;
  tiktok_publish_id: string | null;
  error_message: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  job_status?: string | null;
  job_scheduled_for?: string | null;
  job_published_at?: string | null;
  job_external_post_id?: string | null;
  job_error_message?: string | null;
}

export interface TikTokLibraryFile {
  filename: string;
  size_bytes: number;
  modified_at: string;
  origin: "auto_render" | "carousel" | "manual_upload";
  stream_path: string;
  linked_video_id: string | null;
  linked_title: string | null;
  linked_caption: string | null;
  linked_status: string | null;
  linked_publish_id: string | null;
}

export interface TikTokVideosResponse {
  connection: TikTokConnectionSummary;
  items: TikTokVideo[];
  library?: TikTokLibraryFile[];
}

export interface TikTokAuthUrlResponse {
  url: string;
  redirect_uri: string;
  scopes: string[];
}

export interface MetricSeries {
  metric: string;
  provider: string;
  from: string;
  to: string;
  points: Array<{ date: string; value: number | null; availability: MetricAvailability; missing_reason: string | null }>;
  availability: "available" | "missing" | "partial" | "delayed";
  missing_reason: string | null;
}

export interface Lead {
  id: string;
  site_id: string;
  email: string;
  name: string;
  interest_topic: string;
  lead_status: "New" | "Assigned" | "Contacted" | "Converted" | "Archived";
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  captured_at: string;
}

export interface Member {
  id: string;
  workspace_id: string;
  user_id: string;
  role: Role;
  status: string;
  created_at: string;
  user: { email: string; full_name: string; avatar_url?: string | null };
}
