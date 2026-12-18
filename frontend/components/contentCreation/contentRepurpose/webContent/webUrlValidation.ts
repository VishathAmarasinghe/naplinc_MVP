import {
  WEB_CONTENT_BLOCKED_HOST_EXACT,
  WEB_CONTENT_BLOCKED_HOST_SUFFIXES,
} from './webContentConstants';

export type WebUrlValidationResult =
  | { ok: true; normalizedUrl: string; hostname: string }
  | { ok: false; message: string };

function hostMatchesBlockedSuffix(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return WEB_CONTENT_BLOCKED_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

/**
 * Normalize user input to an absolute https URL when scheme is omitted.
 */
export function normalizeWebUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function validateWebContentUrl(raw: string): WebUrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter a URL to continue.' };
  }

  if (trimmed.length > 2048) {
    return { ok: false, message: 'URL is too long (max 2048 characters).' };
  }

  if (/^(javascript|data|file|blob):/i.test(trimmed)) {
    return { ok: false, message: 'Only public http(s) web pages are supported.' };
  }

  const normalizedUrl = normalizeWebUrlInput(trimmed);

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return { ok: false, message: 'Enter a valid URL (e.g. https://example.com/article).' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, message: 'Only http and https URLs are allowed.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || !hostname.includes('.')) {
    return { ok: false, message: 'Enter a full domain (e.g. example.com/blog/post).' };
  }

  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
    hostname.startsWith('127.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('169.254.')
  ) {
    return { ok: false, message: 'Local or private network URLs are not allowed.' };
  }

  if (WEB_CONTENT_BLOCKED_HOST_EXACT.has(hostname)) {
    return { ok: false, message: 'Search engines and generic homepages are not supported. Link directly to an article.' };
  }

  if (hostMatchesBlockedSuffix(hostname)) {
    if (hostname.includes('linkedin')) {
      return {
        ok: false,
        message: 'LinkedIn URLs are not supported. Use a public blog, newsletter, or article instead.',
      };
    }
    if (hostname.includes('youtube') || hostname === 'youtu.be') {
      return {
        ok: false,
        message: 'YouTube is not supported here. Use Generate from YouTube Video instead.',
      };
    }
    return {
      ok: false,
      message:
        'This site type is not supported. Use public blogs, newsletters, landing pages, or news articles.',
    };
  }

  const path = parsed.pathname.replace(/\/+$/, '') || '/';
  if (path === '/' && !parsed.search && !parsed.hash) {
    return {
      ok: false,
      message: 'Link to a specific article or page, not a site homepage.',
    };
  }

  return { ok: true, normalizedUrl: parsed.toString(), hostname };
}

export function isDuplicateWebUrl(urls: { url: string }[], candidate: string): boolean {
  try {
    const a = new URL(candidate);
    const key = `${a.hostname.toLowerCase()}${a.pathname.replace(/\/+$/, '') || '/'}`;
    return urls.some((item) => {
      try {
        const b = new URL(item.url);
        const other = `${b.hostname.toLowerCase()}${b.pathname.replace(/\/+$/, '') || '/'}`;
        return key === other;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}
