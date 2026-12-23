import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { pdfOf } from '../../test/pdf.ts';
import { fetchPage, fetchSource, FetchError } from './fetchSource.ts';

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), 'utf8');

const html = (body: string, status = 200, type = 'text/html; charset=utf-8'): typeof fetch =>
  (async () => new Response(body, { status, headers: { 'content-type': type } })) as typeof fetch;

async function reason(p: Promise<unknown>): Promise<string> {
  try { await p; } catch (e) {
    expect(e).toBeInstanceOf(FetchError);
    return (e as FetchError).reason;
  }
  throw new Error('expected a FetchError');
}

afterEach(() => { vi.useRealTimers(); });

test('article fixture: title, publisher, publishedAt and paragraphs extracted', async () => {
  const s = await fetchSource('https://news.example.com/reuse', { fetchImpl: html(fixture('article.html')) });
  expect(s.kind).toBe('link');
  expect(s.url).toBe('https://news.example.com/reuse');
  expect(s.title).toBe('Password reuse is still everywhere');
  expect(s.publisher).toBe('Sonar Weekly');
  expect(s.publishedAt).toBe('2026-01-14T09:00:00Z');
  expect(s.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  expect(s.role).toBe('unknown');
  const texts = s.paragraphs.map((p) => p.text);
  expect(texts).toContain('A new survey of 2,400 office workers found that 62% reuse the same password across work and personal accounts, up from 54% two years ago.');
  expect(texts).toContain('What the survey found');
  expect(texts).toContain('Only 31% use a password manager at work.');
  expect(texts).toContain('Why it matters');
  expect(texts.some((t) => t.includes('Copyright'))).toBe(false);
  expect(s.paragraphs.map((p) => p.id)).toEqual(s.paragraphs.map((_, i) => `p${i + 1}`));
});

test('publisher falls back to the hostname and publishedAt to <time datetime>', async () => {
  const page = fixture('article.html')
    .replace('<meta property="og:site_name" content="Sonar Weekly">', '')
    .replace('<meta property="article:published_time" content="2026-01-14T09:00:00Z">', '')
    .replace('<p class="byline">By Dana Reyes</p>', '<p class="byline">By Dana Reyes, <time datetime="2026-01-12">Jan 12</time></p>');
  const s = await fetchSource('https://news.example.com/reuse', { fetchImpl: html(page) });
  expect(s.publisher).toBe('news.example.com');
  expect(s.publishedAt).toBe('2026-01-12');
});

test('2.5 MB body -> FetchError too_large', async () => {
  const chunk = new Uint8Array(256 * 1024).fill(97);
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    // endless: only the 2 MB cap ends the read
    pull(c) {
      sent++;
      c.enqueue(chunk);
    },
  });
  const impl = (async () => new Response(body, { headers: { 'content-type': 'text/html' } })) as typeof fetch;
  expect(await reason(fetchSource('https://big.example.com/', { fetchImpl: impl }))).toBe('too_large');
  expect(sent).toBeLessThan(12);
});

test('timeout after 10 s (fake timers) -> FetchError timeout', async () => {
  vi.useFakeTimers();
  const impl = ((_url: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  })) as typeof fetch;
  const p = reason(fetchSource('https://slow.example.com/', { fetchImpl: impl }));
  await vi.advanceTimersByTimeAsync(9_999);
  let settled = false;
  void p.then(() => { settled = true; });
  await Promise.resolve();
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(await p).toBe('timeout');
});

test('a picture -> unsupported_type; 404 -> http_404; paywall fixture -> no_content', async () => {
  expect(await reason(fetchSource('https://x.example.com/a.png', { fetchImpl: html('x', 200, 'image/png') }))).toBe('unsupported_type');
  expect(await reason(fetchSource('https://x.example.com/gone', { fetchImpl: html('not found', 404) }))).toBe('http_404');
  expect(await reason(fetchSource('https://x.example.com/wall', { fetchImpl: html(fixture('paywall.html')) }))).toBe('no_content');
});

test('text/plain pages are split into paragraphs', async () => {
  const text = 'Plain text report.\n\n' + 'Teams that moved to one inbox answered customers faster than before. '.repeat(6);
  const s = await fetchSource('https://x.example.com/r.txt', { fetchImpl: html(text, 200, 'text/plain') });
  expect(s.paragraphs[0]).toEqual({ id: 'p1', text: 'Plain text report.' });
  expect(s.publisher).toBe('x.example.com');
});

test('http://127.0.0.1 refused unless in allowHosts', async () => {
  const impl = html(fixture('article.html'));
  for (const url of ['http://127.0.0.1:9000/a', 'http://localhost/a', 'http://10.1.2.3/', 'http://192.168.0.4/', 'http://172.20.0.1/', 'http://169.254.169.254/', 'http://[::1]/']) {
    expect(await reason(fetchSource(url, { fetchImpl: impl })), url).toBe('blocked_host');
  }
  expect(await reason(fetchSource('ftp://example.com/a', { fetchImpl: impl }))).toBe('bad_url');
  expect(await reason(fetchSource('not a url', { fetchImpl: impl }))).toBe('bad_url');
  const ok = await fetchSource('http://127.0.0.1:9000/a', { fetchImpl: impl, allowHosts: ['127.0.0.1'] });
  expect(ok.title).toBe('Password reuse is still everywhere');
  // 172.15 and 172.32 are public
  expect((await fetchSource('http://172.32.0.1/', { fetchImpl: impl })).title).toBe('Password reuse is still everywhere');
});

test('a redirect into the local network is refused; a public redirect is followed (review)', async () => {
  const calls: string[] = [];
  const hop = (to: string) => new Response(null, { status: 302, headers: { location: to } });
  const local = (async (u: string) => { calls.push(String(u)); return hop('http://127.0.0.1:8787/api/projects'); }) as unknown as typeof fetch;
  expect(await reason(fetchSource('https://news.example.com/a', { fetchImpl: local }))).toBe('blocked_host');
  expect(calls).toEqual(['https://news.example.com/a']);

  const seen: string[] = [];
  const ok = (async (u: string, init?: RequestInit) => {
    seen.push(`${String(u)} ${init?.redirect}`);
    return String(u).endsWith('/a') ? hop('/b') : new Response(fixture('article.html'), { headers: { 'content-type': 'text/html' } });
  }) as unknown as typeof fetch;
  const s = await fetchSource('https://news.example.com/a', { fetchImpl: ok });
  expect(seen).toEqual(['https://news.example.com/a manual', 'https://news.example.com/b manual']);
  expect(s.url).toBe('https://news.example.com/b');

  const loop = (async () => hop('https://news.example.com/again')) as unknown as typeof fetch;
  expect(await reason(fetchSource('https://news.example.com/a', { fetchImpl: loop }))).toBe('network');
});

test('IPv6 loopback, private and link-local forms and IPv4-mapped addresses are refused (review)', async () => {
  const impl = html('x');
  for (const url of ['http://[::ffff:127.0.0.1]/', 'http://[::ffff:7f00:1]/', 'http://[::ffff:a00:1]/', 'http://[fd00::1]/', 'http://[fc12::1]/', 'http://[fe80::1]/', 'http://[::]/', 'http://[::1]/', 'http://100.64.0.1/']) {
    expect(await reason(fetchSource(url, { fetchImpl: impl })), url).toBe('blocked_host');
  }
});

test('a name that resolves to a private address is refused (review)', async () => {
  const lookup = async (host: string) => (host === 'intranet.example.com' ? ['10.0.0.5'] : ['93.184.216.34']);
  expect(await reason(fetchSource('https://intranet.example.com/', { fetchImpl: html('x'), lookup }))).toBe('blocked_host');
  const s = await fetchSource('https://news.example.com/reuse', { fetchImpl: html(fixture('article.html')), lookup });
  expect(s.publisher).toBe('Sonar Weekly');
});

test('a PDF is read like a page, whole or up to a length; a broken one gives no text', async () => {
  const pdf = (body: Buffer): typeof fetch => (async () => new Response(new Uint8Array(body), { headers: { 'content-type': 'application/pdf' } })) as typeof fetch;
  const long = pdfOf([...Array.from({ length: 60 }, (_, i) => `Page ${i + 1} says something about water.`), 'A dripping tap wastes 15 litres a day.']);
  const url = 'https://water.example.com/report.pdf';
  const { source, raw } = await fetchPage(url, { fetchImpl: pdf(long), maxChars: Infinity });
  expect(source).toMatchObject({ kind: 'link', url, publisher: 'water.example.com' });
  expect(source.paragraphs.at(-1)!.text).toBe('A dripping tap wastes 15 litres a day.');
  expect(raw).toContain('A dripping tap wastes 15 litres a day.');
  expect(await fetchSource(url, { fetchImpl: pdf(long), maxChars: 500 })).toMatchObject({ truncated: true });
  expect(await reason(fetchSource(url, { fetchImpl: pdf(Buffer.from('%PDF-1.7 and nothing')) }))).toBe('no_content');
});
