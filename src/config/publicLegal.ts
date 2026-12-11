/** Public, owner-approved configuration. Null means unpublished/unconfigured.
 * Open-source builds without FIREBASE_HOSTING_ORIGIN leave legal endpoints null
 * and unavailable; official CI injects FIREBASE_HOSTING_ORIGIN at build time.
 * Never put receiver credentials in this client configuration.
 */
import {FIREBASE_HOSTING_ORIGIN} from '@env';

export function publishedLegalUrl(url: string | null): string | null {
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

export function createPublicLegal(rawOrigin?: string | null) {
  const normalized =
    typeof rawOrigin === 'string' ? rawOrigin.trim().replace(/\/+$/, '') : null;
  const verified = publishedLegalUrl(normalized);
  const origin = verified ? new URL(verified).origin : null;

  return {
    publisher: 'Mr.Technology',
    website: 'https://mr.technology',
    contactEmail: 'editor@mr.technology',
    privacyUrl: (origin ? `${origin}/privacy` : null) as string | null,
    termsUrl: (origin ? `${origin}/terms` : null) as string | null,
    reporting: {
      endpoint: (origin ? `${origin}/v1/reports` : undefined) as
        string | undefined,
      allowedOrigins: (origin ? [origin] : []) as string[],
      timeoutMs: 15000,
    },
  };
}

export const publicLegal = createPublicLegal(FIREBASE_HOSTING_ORIGIN);
