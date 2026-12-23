import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { FETCH_MAX_BYTES, FETCH_TIMEOUT_MS, SOURCE_MAX_CHARS, type Source } from '@vb/schema';
import { limitParagraphs, splitParagraphs } from './paragraphs.ts';

export type FetchReason = 'bad_url' | 'blocked_host' | 'timeout' | 'too_large' | 'unsupported_type' | 'no_content' | 'network' | `http_${number}`;

export class FetchError extends Error {
  override name = 'FetchError';
  constructor(readonly reason: FetchReason, message?: string) { super(message ?? `Could not read the page: ${reason}`); }
}

export type FetchOptions = {
  fetchImpl?: typeof fetch; allowHosts?: string[];
  /** Resolves a host name to its addresses. Default: the system resolver, except with a custom fetchImpl (tests), which skips it. */
  lookup?: (host: string) => Promise<string[]>;
};

const MAX_REDIRECTS = 5;

const MIN_TEXT = 300;

function blockedV4(h: string): boolean {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 127 || a === 10 || a === 0 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

/** Expands an IPv6 address to its eight 16-bit groups (an embedded dotted IPv4 tail becomes two groups). */
function v6Groups(h: string): number[] | null {
  let addr = h;
  const tail = addr.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (tail) {
    const [a, b, c, d] = tail[1]!.split('.').map(Number) as [number, number, number, number];
    addr = addr.slice(0, -tail[1]!.length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, rest] = addr.split('::') as [string, string | undefined];
  const parse = (x: string) => (x ? x.split(':').map((g) => parseInt(g, 16)) : []);
  const left = parse(head);
  const right = rest === undefined ? [] : parse(rest);
  const fill = rest === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array<number>(Math.max(fill, 0)).fill(0), ...right];
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

function blockedV6(h: string): boolean {
  const g = v6Groups(h);
  if (!g) return false;
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return blockedV4(`${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`); // ::ffff:a.b.c.d
  return (g[0]! & 0xfe00) === 0xfc00 || (g[0]! & 0xffc0) === 0xfe80; // fc00::/7 unique local, fe80::/10 link-local
}

/** Loopback, private, link-local and shared-address hosts are refused (no requests into the local network). */
function blockedHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  return isIP(h) === 6 ? blockedV6(h) : blockedV4(h);
}

const systemLookup = async (host: string) => (await dnsLookup(host, { all: true })).map((a) => a.address);

/** Refuses a URL that is not http(s), names a blocked address, or resolves to one. */
async function checkUrl(u: URL, opts: FetchOptions): Promise<void> {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new FetchError('bad_url');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if ((opts.allowHosts ?? []).includes(host)) return;
  if (blockedHost(host)) throw new FetchError('blocked_host');
  const lookup = opts.lookup ?? (opts.fetchImpl ? null : systemLookup);
  if (!lookup || isIP(host)) return;
  let addresses: string[];
  try { addresses = await lookup(host); } catch { throw new FetchError('network', `could not resolve ${host}`); }
  if (addresses.some(blockedHost)) throw new FetchError('blocked_host');
}

async function readCapped(res: Response, controller: AbortController): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > FETCH_MAX_BYTES) {
      controller.abort();
      await reader.cancel().catch(() => undefined);
      throw new FetchError('too_large');
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

const clean = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

function fromHtml(raw: string, url: URL): Omit<Source, 'id' | 'kind' | 'url' | 'fetchedAt' | 'role'> {
  const { document } = parseHTML(raw);
  const meta = (prop: string) => clean(document.querySelector(`meta[property="${prop}"], meta[name="${prop}"]`)?.getAttribute('content'));
  const publisher = meta('og:site_name') || url.hostname;
  const publishedAt = meta('article:published_time') || clean(document.querySelector('time[datetime]')?.getAttribute('datetime')) || undefined;
  const article = new Readability(document as unknown as Document).parse();
  const text = clean(article?.textContent);
  if (!article || text.length < MIN_TEXT) throw new FetchError('no_content');
  const { document: body } = parseHTML(`<!DOCTYPE html><html><body>${article.content ?? ''}</body></html>`);
  const texts = [...body.querySelectorAll('p, li, h2, h3')]
    // a <p> inside an <li> is read once, through the li
    .filter((el) => !(el.tagName === 'P' && el.parentElement?.closest('li')))
    .map((el) => clean(el.textContent))
    .filter(Boolean);
  const title = meta('og:title') || clean(article.title) || undefined;
  return {
    ...(title ? { title } : {}), publisher, ...(publishedAt ? { publishedAt } : {}),
    paragraphs: texts.map((t, i) => ({ id: `p${i + 1}`, text: t })),
  };
}

/** Fetch a page and extract its article text as numbered paragraphs. Throws FetchError with a reason. */
export async function fetchSource(url: string, opts: FetchOptions = {}): Promise<Source> {
  return (await fetchPage(url, opts)).source;
}

/** fetchSource plus the raw body (ingest writes it to source/fetched.html). */
export async function fetchPage(url: string, opts: FetchOptions = {}): Promise<{ source: Source; raw: string }> {
  const page = await readPage(url, opts);
  const { paragraphs, truncated } = limitParagraphs(page.source.paragraphs, SOURCE_MAX_CHARS);
  return { ...page, source: { ...page.source, paragraphs, ...(truncated ? { truncated: true as const } : {}) } };
}

async function readPage(url: string, opts: FetchOptions): Promise<{ source: Source; raw: string }> {
  let u: URL;
  try { u = new URL(url); } catch { throw new FetchError('bad_url'); }
  await checkUrl(u, opts);

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, FETCH_TIMEOUT_MS);
  try {
    let res: Response;
    // Redirects are followed by hand so every hop is checked like the first URL.
    for (let hops = 0; ; hops++) {
      try {
        res = await (opts.fetchImpl ?? fetch)(u.href, { signal: controller.signal, redirect: 'manual', headers: { accept: 'text/html,text/plain' } });
      } catch (e) {
        throw timedOut ? new FetchError('timeout') : new FetchError('network', (e as Error).message);
      }
      const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (!location) break;
      if (hops >= MAX_REDIRECTS) throw new FetchError('network', 'too many redirects');
      try { u = new URL(location, u); } catch { throw new FetchError('bad_url'); }
      await checkUrl(u, opts);
    }
    if (!res.ok) throw new FetchError(`http_${res.status}`);
    const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (type !== 'text/html' && type !== 'text/plain') throw new FetchError('unsupported_type');
    let raw: string;
    try { raw = await readCapped(res, controller); } catch (e) {
      if (e instanceof FetchError) throw e;
      throw timedOut ? new FetchError('timeout') : new FetchError('network', (e as Error).message);
    }
    const base = { id: 's1', kind: 'link' as const, url: u.href, fetchedAt: new Date().toISOString(), role: 'unknown' as const };
    if (type === 'text/plain') {
      if (clean(raw).length < MIN_TEXT) throw new FetchError('no_content');
      return { source: { ...base, publisher: u.hostname, paragraphs: splitParagraphs(raw) }, raw };
    }
    return { source: { ...base, ...fromHtml(raw, u) }, raw };
  } finally {
    clearTimeout(timer);
  }
}
