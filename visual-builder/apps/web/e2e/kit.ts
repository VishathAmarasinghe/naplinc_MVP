import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

/** Tools for the tests of the canvas, taken over from the carousel editor. They read the page through `window.__editor` (editor/testing.ts). */

export type Boxes = Record<string, [number, number, number, number]>;
type Hook = {
  state(): { pageId: string; chosen: string[]; selection: string | null; item: string | null; ground: boolean; cropping: string | null; editing: string | null; view: { status: string; design: unknown }; notice: { text: string } | null };
  live(): { frame: { cx: number; cy: number; w: number; h: number; angle: number } | null; words: unknown; drawn: number; busy: string | null; guides: unknown[] };
  goTo(id: string): void; select(id: string | null): void; choose(ids: string[]): void; stepTimes: number[];
  /** Everything the user was told since the page was opened. */
  notices: string[];
  ids(pageId: string): string[]; boxes(pageId: string): Boxes; element(pageId: string, id: string): Element | null;
};
declare global { interface Window { __editor: Hook } }

export const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

export type N = { id: string; children?: N[]; runs?: { text: string }[]; name?: string; style?: Record<string, string>; group?: string; angle?: number; hidden?: true; pinned?: true; [k: string]: unknown };
export type D = { pages: { id: string; root: N; background: { type: string; color?: string }[] }[] };
export type At = { x: number; y: number; scale: number };

const ids = new Map<string, number>();
/** A new post made from a template, for one test. */
export async function postOf(request: APIRequestContext, slug: string): Promise<string> {
  const n = (ids.get(slug) ?? 0) + 1;
  ids.set(slug, n);
  const res = await request.post(`/api/templates/${slug}/start`, { data: { name: `${slug} ${Date.now()} ${n}` } });
  expect(res.ok(), await res.text()).toBe(true);
  return ((await res.json()) as { id: string }).id;
}

/** A post whose page holds just these parts. */
export async function postWith(request: APIRequestContext, slug: string, parts: N[]): Promise<string> {
  const id = await postOf(request, slug);
  const { design, meta } = (await (await request.get(`/api/projects/${id}`)).json()) as { design: D; meta: { head: number } };
  const root = design.pages[0]!.root;
  const ops = [...root.children!.map((c) => ({ op: 'delete', id: c.id })), ...[...parts].reverse().map((node) => ({ op: 'insert', parentId: root.id, afterId: null, node }))];
  const res = await request.post(`/api/projects/${id}/ops`, { data: { baseVersion: meta.head, author: 'user', ops } });
  expect(res.status(), await res.text()).toBe(200);
  return id;
}

/** Opens a post and waits until it is drawn with its fonts. Gives the ids of its pages. */
export async function openPost(page: Page, id: string): Promise<string[]> {
  await page.goto('about:blank'); // a new page, also when only the part after # would change
  await page.goto(`/#/p/${id}`);
  await page.waitForFunction(() => {
    const doc = (document.querySelector('[data-slide] iframe') as HTMLIFrameElement | null)?.contentDocument;
    return !!window.__editor?.state().view && !!doc?.querySelector('[data-vb-id]') && doc.fonts.status === 'loaded' && window.__editor.live().drawn > 0;
  }, null, { timeout: 60_000 });
  await page.waitForTimeout(250);
  return (await design(page)).pages.map((p) => p.id);
}

/** Where the open page stands on the screen, once it has come to rest. */
export async function pageAt(page: Page, pageId?: string): Promise<At> {
  if (pageId) await page.evaluate((id) => window.__editor.goTo(id), pageId);
  const layer = page.locator(`[data-slide${pageId ? `="${pageId}"` : ''}] [data-active-layer]`);
  await layer.waitFor();
  let last = '';
  for (let i = 0; i < 40; i++) {
    const box = (await layer.boundingBox())!;
    const now = [box.x, box.y, box.width].join();
    if (now === last) return { x: box.x, y: box.y, scale: box.width / 1080 };
    last = now;
    await page.waitForTimeout(60);
  }
  throw new Error('the page does not come to rest');
}

/** A panel of the left side, by the name under its icon. */
export async function openPanel(page: Page, name: string): Promise<void> {
  const b = page.getByRole('navigation', { name: 'Design tools' }).getByRole('button', { name, exact: true });
  if (await b.getAttribute('aria-expanded') !== 'true') await b.click();
}
/** Place and size of what is selected. */
export async function openPosition(page: Page): Promise<void> {
  const b = page.getByRole('button', { name: 'Position', exact: true });
  if (await b.getAttribute('aria-pressed') !== 'true') await b.click();
}

export const design = (page: Page): Promise<D> => page.evaluate(() => window.__editor.state().view.design as D);
const find = (n: N, x: string): N | null => (n.id === x ? n : (n.children ?? []).map((c) => find(c, x)).find(Boolean) ?? null);
export const node = async (page: Page, x: string): Promise<N> => (await design(page)).pages.map((p) => find(p.root, x)).find(Boolean)!;
export const boxes = (page: Page, pageId: string): Promise<Boxes> => page.evaluate((id) => window.__editor.boxes(id), pageId);
export const chosen = (page: Page) => page.evaluate(() => window.__editor.state().chosen);
export const choose = (page: Page, list: string[]) => page.evaluate((x) => window.__editor.choose(x), list);
export const live = (page: Page) => page.evaluate(() => window.__editor.live().frame!);
export const notices = (page: Page) => page.evaluate(() => [...window.__editor.notices]);
/** A move with the arrow keys stays open for a moment, and is only then sent. */
export const saved = (page: Page): Promise<unknown> => page.waitForFunction(() => !window.__editor.live().busy && window.__editor.state().view.status === 'saved', null, { timeout: 120_000 });

export const on = (at: At, x: number, y: number) => ({ x: at.x + x * at.scale, y: at.y + y * at.scale });
export const click = async (page: Page, at: At, x: number, y: number, o: Parameters<Page['mouse']['click']>[2] = {}) => { const p = on(at, x, y); await page.mouse.click(p.x, p.y, o); };
export const grip = async (page: Page, which: string) => { const b = (await page.locator(`[data-handle="${which}"]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
export const near = (a: number[], b: number[], what: string, by = 1) => a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${what}: ${a.map(Math.round)} should be ${b.map(Math.round)}`).toBeLessThan(by));

export async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }, steps = 4): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps });
  await page.mouse.up();
}

/** What differs between two looks at a page, by more than `by` pixels. */
export const changes = (was: Boxes, now: Boxes, by = 1): string[] => [...new Set([...Object.keys(was), ...Object.keys(now)])]
  .filter((k) => !was[k] || !now[k] || was[k]!.some((v, i) => Math.abs(v - now[k]![i]!) > by))
  .map((k) => `${k} ${was[k]?.map((v) => v.toFixed(1))} → ${now[k]?.map((v) => v.toFixed(1))}`);

/** Nothing is lost by saving and opening again, and nothing had to be told to the user. */
export async function kept(page: Page, id: string, pageId: string): Promise<void> {
  await saved(page);
  expect(await notices(page)).toEqual([]);
  const before = await boxes(page, pageId);
  await openPost(page, id);
  expect(changes(before, await boxes(page, pageId))).toEqual([]);
}

/** The PNG files of the export; every text is accepted as it is, because no model checks them here. */
async function exported(request: APIRequestContext, id: string): Promise<string[]> {
  for (let i = 0; i < 3; i++) {
    const res = await request.post(`/api/projects/${id}/export`, { data: { format: 'png' }, timeout: 90_000 });
    const body = (await res.json()) as { files?: { url: string }[]; error?: string; report?: { texts: { partId: string; verdict: string; accepted: boolean }[] } };
    if (res.ok()) return body.files!.map((f) => f.url);
    expect(body.error, JSON.stringify(body)).toBe('claims_open');
    for (const t of body.report!.texts) if (!t.accepted && t.verdict !== 'supported') await request.post(`/api/projects/${id}/claims/accept`, { data: { partId: t.partId, accept: true } });
  }
  throw new Error('the export stays closed');
}

/** The canvas in its own size against the exported PNG: the largest share of pixels that differ clearly. */
export async function differs(page: Page, request: APIRequestContext, browser: Browser, baseURL: string, id: string): Promise<number> {
  await saved(page);
  const list = (await design(page)).pages.map((p) => p.id);
  let worst = 0;
  const shot = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await shot.goto(`${baseURL}/api/brand`); // so that the paths of fonts and pictures are right
  const files = await exported(request, id);
  expect(files).toHaveLength(list.length);
  for (const [i, pageId] of list.entries()) {
    await pageAt(page, pageId);
    const html = await page.evaluate((p) => `<!doctype html>${(document.querySelector(`[data-slide="${p}"] iframe`) as HTMLIFrameElement).contentDocument!.documentElement.outerHTML}`, pageId);
    await shot.setContent(html, { waitUntil: 'load' });
    await shot.evaluate(() => document.fonts.ready.then(() => undefined));
    const [own, png] = [await shot.screenshot(), await (await request.get(files[i]!)).body()];
    worst = Math.max(worst, await shot.evaluate(async ([a, b]) => {
      const read = async (s: string) => { const g = new Image(); g.src = `data:image/png;base64,${s}`; await g.decode(); const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d')!; x.drawImage(g, 0, 0); return { data: x.getImageData(0, 0, 1080, 1350).data, w: g.naturalWidth, h: g.naturalHeight }; };
      const [p, q] = [await read(a!), await read(b!)];
      if (q.w !== 1080 || q.h !== 1350) throw new Error(`the export is ${q.w} × ${q.h}`);
      let n = 0;
      for (let k = 0; k < p.data.length; k += 4) if (Math.abs(p.data[k]! - q.data[k]!) + Math.abs(p.data[k + 1]! - q.data[k + 1]!) + Math.abs(p.data[k + 2]! - q.data[k + 2]!) > 30) n++;
      return n / (1080 * 1350);
    }, [own.toString('base64'), png.toString('base64')]));
  }
  await shot.close();
  return worst;
}
