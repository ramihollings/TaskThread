/** Public, owner-approved configuration. Null means unpublished/unconfigured.
 * Proposed privacy path /privacy/task-thread is deliberately not a live URL.
 * Never put receiver credentials in this client configuration.
 */
export const publicLegal = {
  publisher: 'Mr.Technology',
  website: 'https://mr.technology',
  contactEmail: 'editor@mr.technology',
  privacyUrl: null as string | null,
  termsUrl: null as string | null,
  reporting: {
    endpoint: undefined as string | undefined,
    allowedOrigins: [] as string[],
    timeoutMs: 15000,
  },
};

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
