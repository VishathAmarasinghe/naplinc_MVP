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
  return (from && pathInApp(from)) || '/dashboard';
}

/** The path when it stays inside the app. Read as a browser does: `/\host` and `/<tab>/host` are other sites. */
function pathInApp(from: string): string | null {
  const app = 'http://app.invalid';
  if (!from.startsWith('/') || !URL.canParse(from, app)) return null;
  const url = new URL(from, app);
  // `/.//host` becomes `//host` only here
  if (url.origin !== app || url.pathname.startsWith('//')) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The sign-in page that afterwards returns to this address. */
export function signInPath(pathname: string, search: string): string {
  return pathname === '/' ? '/signin' : `/signin?${new URLSearchParams({ from: pathname + search })}`;
}
