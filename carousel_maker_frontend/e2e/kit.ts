import type { APIRequestContext, Page } from '@playwright/test';

/** What `carousel_BE/scripts/test-workspace.ts` makes. Fixed here, because tests are listed before the servers start. */
export const projects = (): { name: string }[] => ['Real 1', 'Real 2', 'Real 3', 'Real 4', 'Real 5', 'Template dark-tape-labels', 'Template winding-road-map'].map((name) => ({ name }));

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
  goTo(id: string): void; select(id: string | null): void; choose(ids: string[]): void; stepTimes: number[];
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

export const boxes = (page: Page, pageId: string): Promise<Boxes> => page.evaluate((id) => window.__carousel.boxes(id), pageId);
export const saved = (page: Page): Promise<unknown> => page.waitForFunction(() => window.__carousel.state().view.status === 'saved', null, { timeout: 120_000 });

export async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }, steps = 4): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps });
  await page.mouse.up();
}
