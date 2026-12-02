export const DEFAULT_FACEBOOK_GROUP_FALLBACK_URL = 'https://www.facebook.com/groups/2204215513811022';

/** Strips query parameters (e.g. ?should_open_composer=true), hash fragments, and trailing slashes. */
export function sanitizeFacebookGroupUrl(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return '';
  return trimmed.split('?')[0].split('#')[0].replace(/\/+$/, '');
}

/** Resolves the configured default Facebook Group URL from env or fallback. */
export function resolveDefaultFacebookGroupUrl(): string {
  const configured = sanitizeFacebookGroupUrl(process.env.FACEBOOK_GROUP_URL);
  return configured && /^https?:\/\//i.test(configured) ? configured : DEFAULT_FACEBOOK_GROUP_FALLBACK_URL;
}

/** Extracts the Facebook Group ID or slug from a group URL. */
export function extractFacebookGroupId(raw?: string | null): string | null {
  return raw?.match(/\/groups\/([^/?#]+)/)?.[1] ?? null;
}
