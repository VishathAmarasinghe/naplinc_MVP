import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { FETCH_MAX_BYTES, FETCH_TIMEOUT_MS, type Source } from '@vb/schema';
import { splitParagraphs } from './paragraphs.ts';

export type FetchReason = 'bad_url' | 'blocked_host' | 'timeout' | 'too_large' | 'unsupported_type' | 'no_content' | 'network' | `http_${number}`;

export class FetchError extends Error {
  override name = 'FetchError';
  constructor(readonly reason: FetchReason, message?: string) { super(message ?? `Could not read the page: ${reason}`); }
}

export type FetchOptions = { fetchImpl?: typeof fetch; allowHosts?: string[] };

const MIN_TEXT = 300;

/** Loopback, private and link-local hosts are refused (no requests into the local network). */
function blockedHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h === '::1' || h === '0.0.0.0') return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || a === 0;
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
  let u: URL;
  try { u = new URL(url); } catch { throw new FetchError('bad_url'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new FetchError('bad_url');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (blockedHost(host) && !(opts.allowHosts ?? []).includes(host)) throw new FetchError('blocked_host');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, FETCH_TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await (opts.fetchImpl ?? fetch)(u.href, { signal: controller.signal, redirect: 'follow', headers: { accept: 'text/html,text/plain' } });
    } catch (e) {
      throw timedOut ? new FetchError('timeout') : new FetchError('network', (e as Error).message);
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
