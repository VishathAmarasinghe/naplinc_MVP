import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { FileStore } from '@vb/store';
import sample from './fixtures/sample-design.json' with { type: 'json' };
import { makePng } from './png.ts';

export const WORKSPACE = `.tmp-e2e-workspace${Number(process.env.E2E_SLOT || 0) || ''}`;
export const frame = (page: Page) => page.frameLocator('[data-testid="canvas-frame"]');

/** The sample design without its layout problems: the review gate fails on errors of any age, so a passing review needs it. */
export function cleanSample(): unknown {
  const d = structuredClone(sample) as unknown as { pages: { root: { style: Record<string, string>; children: { id: string; move?: unknown }[] } }[]; claims: { nodeId: string }[] };
  const [cover, closing] = [d.pages[0]!.root, d.pages[1]!.root];
  delete cover.children.find((c) => c.id === 'n5')!.move;
  cover.style.gap = '24px';
  closing.children = closing.children.filter((c) => c.id !== 'n14' && c.id !== 'n15');
  closing.style.gap = '64px';
  d.claims = d.claims.filter((c) => c.nodeId !== 'n17');
  return d;
}

/** A project holding the sample design (or another), with the photo a1 seeded the way an upload would store it. */
export async function seedProject(request: APIRequestContext, name: string, design: unknown = sample) {
  const res = await request.post('/api/projects', { data: { name, format: 'carousel', design } });
  expect(res.status()).toBe(201);
  const meta = (await res.json()) as { id: string };
  const png = makePng(800, 400, (x, y) => [180 + (x % 60), 160 + (y % 80), 120]);
  const asset = await new FileStore(WORKSPACE).saveAsset(meta.id, { original: png, preview: png, ext: 'png' }, { mime: 'image/png', width: 800, height: 400, brightness: 0.8 });
  expect(asset.id).toBe('a1');
  return meta;
}

export async function open(page: Page, name: string) {
  const all = (await (await page.request.get('/api/projects')).json()) as { id: string; name: string }[];
  // A new page each time, also when only the part after # would change.
  await page.goto('about:blank');
  await page.goto(`/#/p/${all.find((p) => p.name === name)!.id}`);
  await expect(page.getByTestId('canvas-panel')).toBeVisible();
  await expect(page.getByTestId('canvas-frame')).toBeVisible(); // hidden until its fonts are there
}


/** Centre of a part of the page, in the parent page's coordinates (the frame is scaled). */
export async function partPoint(page: Page, selector: string, at: { fx?: number; fy?: number } = {}) {
  const box = (await page.getByTestId('canvas-box').boundingBox())!;
  const r = await page.getByTestId('canvas-frame').evaluate((el, sel) => {
    const e = (el as HTMLIFrameElement).contentDocument!.querySelector(sel);
    if (!e) throw new Error(`no ${sel} in the canvas`);
    const b = e.getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height };
  }, selector);
  const s = box.width / 1080;
  return { x: box.x + (r.x + r.w * (at.fx ?? 0.5)) * s, y: box.y + (r.y + r.h * (at.fy ?? 0.5)) * s };
}

export async function clickPart(page: Page, selector: string, opts: { double?: boolean; fx?: number; fy?: number } = {}) {
  const p = await partPoint(page, selector, opts);
  if (opts.double) await page.mouse.dblclick(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

export const selection = (page: Page) => page.getByTestId('selection');
