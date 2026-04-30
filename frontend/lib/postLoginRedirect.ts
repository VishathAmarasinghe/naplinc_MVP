/**
 * Where to send the user after a successful sign-in / sign-up.
 * Supports relative `from` (same app) and absolute `returnUrl` for trusted
 * origins (e.g. studio.naplinc.com).
 */

function parseAllowedReturnOrigins(): string[] {
  const raw =
    process.env.NEXT_PUBLIC_STUDIO_ORIGINS ||
    process.env.NEXT_PUBLIC_STUDIO_URL ||
    '';
  if (!raw.trim()) {
    return [];
  }
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function resolvePostLoginTarget(searchParams: URLSearchParams): string {
  const returnUrl = searchParams.get('returnUrl');
  if (returnUrl) {
    try {
      const u = new URL(returnUrl);
      const allowed = parseAllowedReturnOrigins();
      const selfOrigin =
        typeof window !== 'undefined' ? window.location.origin : '';
      if (allowed.includes(u.origin) || u.origin === selfOrigin) {
        return returnUrl;
      }
    } catch {
      // ignore malformed URL
    }
  }

  const from = searchParams.get('from');
  if (from && from.startsWith('/') && !from.startsWith('//')) {
    return from;
  }

  return '/dashboard';
}
