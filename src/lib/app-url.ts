const CANONICAL_APP_URL = 'https://digizelle.fr';

/** Resolve a canonical app URL for links in emails and background jobs. */
export function getAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  const candidates = [
    env.NEXT_PUBLIC_APP_URL,
    env.NEXT_PUBLIC_SITE_URL,
    env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined,
    env.NEXTAUTH_URL?.replace(/\/api\/auth\/?$/, ''),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
      return url.toString().replace(/\/$/, '');
    } catch {
      // Ignore malformed deployment configuration and try the next source.
    }
  }

  return CANONICAL_APP_URL;
}
