import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

/** What `carousel_BE/scripts/test-workspace.ts` makes. Fixed here, because tests are listed before the servers start. */
export const projects = (): { name: string }[] => ['Real 1', 'Real 2', 'Real 3', 'Real 4', 'Real 5', 'Template dark-tape-labels', 'Template winding-road-map'].map((name) => ({ name }));

/** One carousel of every template. */
export const templates = (): { name: string }[] => ['beige-line-art', 'black-mono-terminal', 'bold-giant-number', 'burgundy-serif-story', 'dark-neon-glow', 'dark-tape-labels', 'forest-paired-cards', 'grid-paper-tall-caps', 'lilac-soft-arcs', 'lime-boxed-words', 'navy-data-charts', 'pink-retro-windows', 'purple-ribbon-round', 'sky-dot-counts', 'split-two-sides', 'sunrise-warm-blur', 'white-blue-curves', 'winding-road-map'].map((slug) => ({ name: `Template ${slug}` }));

/** A copy of one of them for one test, so that tests do not disturb each other. */
export async function copyOf(request: APIRequestContext, name: string): Promise<string> {
  const list = await (await request.get('/api/projects')).json() as { id: string; name: string }[];
  const { id } = list.find((p) => p.name === name)!;
  return (await (await request.post(`/api/projects/${id}/copy`)).json() as { id: string }).id;
}

export type Boxes = Record<string, [number, number, number, number]>;
type Hook = {
  state(): { pageId: string; chosen: string[]; selection: string | null; ground: boolean; cropping: string | null; editing: string | null; view: { status: string; design: { pages: { id: string }[] } }; notices: { text: string }[] };
  live(): { frame: { cx: number; cy: number; w: number; h: number; angle: number } | null; drawn: number; guides: unknown[] };
  reading(): { asking: boolean; problems: { kind: string; nodeId: string; pageId: string; fix?: unknown[] }[]; texts: { nodeId: string; pageId: string; use: string | null }[] };
  goTo(id: string): void; select(id: string | null): void; selectGround(): void; choose(ids: string[]): void; stepTimes: number[];
  ids(pageId: string): string[]; boxes(pageId: string): Boxes; element(pageId: string, id: string): Element | null;
};
declare global { interface Window { __carousel: Hook } }

export async function openCarousel(page: Page, id: string): Promise<string[]> {
  await page.goto(`/c/${id}`);
  await page.waitForFunction(() => {
    const c = window.__carousel;
    const pages = c?.state().view?.design.pages;
    return !!pages?.length && pages.every((p) => { const s = document.querySelector(`[data-slide="${p.id}"] iframe`) as HTMLIFrameElement | null; return !!s?.contentDocument?.querySelector('[data-vb-id]') && s.contentDocument.fonts.status === 'loaded'; }) && c.live().drawn >= pages.length;
  }, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
  return page.evaluate(() => window.__carousel.state().view.design.pages.map((p) => p.id));
}

export async function openSlide(page: Page, pageId: string): Promise<{ x: number; y: number; scale: number }> {
  await page.evaluate((id) => window.__carousel.goTo(id), pageId);
  const layer = page.locator(`[data-slide="${pageId}"] [data-active-layer]`);
  await layer.waitFor();
  // It may still take its size from the window.
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const box = (await layer.boundingBox())!;
    if (box.x === last) return { x: box.x, y: box.y, scale: box.width / 1080 };
    last = box.x;
    await page.waitForTimeout(60);
  }
  throw new Error('the rail does not come to rest');
}

/** A panel of the left side, by the name under its icon. */
export async function openPanel(page: Page, name: string): Promise<void> {
  const b = page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name, exact: true });
  if (await b.getAttribute('aria-expanded') !== 'true') await b.click();
}
/** Place and size of what is selected. */
export async function openPosition(page: Page): Promise<void> {
  const b = page.getByRole('button', { name: 'Position', exact: true });
  if (await b.getAttribute('aria-pressed') !== 'true') await b.click();
}

export const boxes = (page: Page, pageId: string): Promise<Boxes> => page.evaluate((id) => window.__carousel.boxes(id), pageId);
export const saved = (page: Page): Promise<unknown> => page.waitForFunction(() => window.__carousel.state().view.status === 'saved', null, { timeout: 120_000 });

export async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }, steps = 4): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps });
  await page.mouse.up();
}

/** The PNG files of the export; every text is accepted as it is, because no model checks them here. */
export async function exported(request: APIRequestContext, id: string): Promise<string[]> {
  for (let i = 0; i < 3; i++) {
    const res = await request.post(`/api/projects/${id}/export`, { data: { format: 'png' }, timeout: 90_000 });
    const body = await res.json() as { files?: { url: string }[]; error?: string; report?: { texts: { partId: string; verdict: string; accepted: boolean }[] } };
    if (res.ok()) return body.files!.map((f) => f.url);
    expect(body.error, JSON.stringify(body)).toBe('claims_open');
    for (const t of body.report!.texts) if (!t.accepted && t.verdict !== 'supported') await request.post(`/api/projects/${id}/claims/accept`, { data: { partId: t.partId, accept: true } });
  }
  throw new Error('the export stays closed');
}

/** The canvas of every slide in its own size against its exported PNG: the largest share of pixels that differ clearly. */
export async function differs(page: Page, request: APIRequestContext, browser: Browser, baseURL: string, id: string): Promise<number> {
  await saved(page);
  const files = await exported(request, id);
  const slides = await page.evaluate(() => window.__carousel.state().view.design.pages.map((p) => `<!doctype html>${(document.querySelector(`[data-slide="${p.id}"] iframe`) as HTMLIFrameElement).contentDocument!.documentElement.outerHTML}`));
  expect(files).toHaveLength(slides.length);
  const shot = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await shot.goto(`${baseURL}/api/brand`); // so that the paths of fonts and pictures are right
  let worst = 0;
  for (const [i, html] of slides.entries()) {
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
