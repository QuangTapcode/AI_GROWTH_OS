ALTER TABLE community_hub_settings
  DROP COLUMN IF EXISTS last_tiktok_comment_sync_at;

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
      'zalo_message'
    )
  );
