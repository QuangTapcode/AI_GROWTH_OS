-- Support TikTok Studio / TikTok Business comment scanning and automated replies

ALTER TABLE community_messages
  DROP CONSTRAINT IF EXISTS community_messages_platform_check;

ALTER TABLE community_messages
  ADD CONSTRAINT community_messages_platform_check
  CHECK (
    platform IN (
      'facebook_comment',
      'facebook_message',
      'website_comment',
      'manual',
      'tripc_chat',
      'telegram_message',
      'instagram_message',
      'instagram_comment',
      'zalo_message',
      'tiktok_comment'
    )
  );

ALTER TABLE community_hub_settings
  ADD COLUMN IF NOT EXISTS last_tiktok_comment_sync_at TIMESTAMPTZ;
