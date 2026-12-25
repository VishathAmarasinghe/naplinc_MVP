import { expect, test, type Page } from '@playwright/test';
import { oldCarousels } from './designs.ts';
import { seedProject } from './helpers.ts';
import { boxes, changes, choose, chosen, design, kept, live, mod, node, notices, openPost, pageAt, postOf, saved, type N } from './kit.ts';
import { makePng } from './png.ts';

/** Zoom, pasted and dropped things, moving a picture in its frame, small windows and old carousels. */

const png = makePng(400, 300, (x, y) => [x % 256, y % 256, 120]).toString('base64');
const parts = async (page: Page) => (await design(page)).pages[0]!.root.children!;

/** A paste or a drop as the browser sends it. */
const give = (page: Page, how: 'paste' | 'drop', what: { text?: string; png?: string }) => page.evaluate(([kind, w]) => {
  const data = new DataTransfer();
  if (w.text) data.setData('text/plain', w.text);
  if (w.png) data.items.add(new File([Uint8Array.from(atob(w.png), (c) => c.charCodeAt(0))], 'a.png', { type: 'image/png' }));
  if (kind === 'paste') document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  else document.querySelector('[data-active-layer]')!.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
}, [how, what] as const);

test('zoom: buttons, Cmd and the wheel, and back to the size of the window; a part still moves where the pointer goes', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = (await openPost(page, id)) as [string];
  const zoom = page.getByRole('group', { name: 'Zoom' });
  const whole = (await pageAt(page)).scale;
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  const more = (await pageAt(page)).scale;
  expect(more).toBeGreaterThan(whole);
  await zoom.getByRole('button', { name: 'Zoom out' }).click();
  expect((await pageAt(page)).scale).toBeLessThan(more);

  const at = await pageAt(page);
  await page.mouse.move(at.x + 200, at.y + 200);
  await page.keyboard.down(mod);
  await page.mouse.wheel(0, -250);
  await page.keyboard.up(mod);
  const near = await pageAt(page);
  expect(near.scale).toBeGreaterThan(at.scale * 1.5);

  const [first] = await page.evaluate((x) => window.__editor.ids(x), p);
  await choose(page, [first!]);
  const was = await live(page);
  await page.keyboard.press('Shift+ArrowDown');
  expect((await live(page)).cy - was.cy).toBeCloseTo(10, 0);

  await zoom.getByRole('button', { name: /fit to the window/ }).click();
  expect((await pageAt(page)).scale).toBeCloseTo(whole, 3);
});

test('pasted words, a pasted and a dropped picture become new parts, one undo step each', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = (await openPost(page, id)) as [string];
  const before = (await parts(page)).length;
  await give(page, 'paste', { text: 'Words from somewhere else' });
  await expect.poll(async () => (await parts(page)).length).toBe(before + 1);
  const words = await node(page, (await chosen(page))[0]!);
  expect(words.runs?.map((r) => r.text).join('')).toBe('Words from somewhere else');
  for (const [i, how] of (['paste', 'drop'] as const).entries()) {
    await give(page, how, { png });
    await expect.poll(async () => (await parts(page)).length).toBe(before + 2 + i);
    expect((await node(page, (await chosen(page))[0]!)).type).toBe('image');
  }
  await page.waitForTimeout(300);
  await kept(page, id, p);
  for (let n = 2; n >= 0; n--) {
    await page.keyboard.press(`${mod}+z`);
    await expect.poll(async () => (await parts(page)).length).toBe(before + n);
  }
});

test('a picture is moved in its frame after a double-click; the frame stays, Escape ends it, one undo brings it back', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = (await openPost(page, id)) as [string];
  await give(page, 'paste', { png });
  await expect.poll(async () => (await node(page, (await chosen(page))[0] ?? 'none'))?.type).toBe('image');
  const [pic] = (await chosen(page)) as [string];
  const [f0, a0] = [await live(page), await pageAt(page)];
  await page.mouse.click(a0.x + f0.cx * a0.scale, a0.y + f0.cy * a0.scale);
  await page.getByRole('region', { name: 'Image' }).getByLabel('Zoom').fill('2');
  await saved(page);
  const [frame, at, was] = [await live(page), await pageAt(page), await node(page, pic)];
  const middle = { x: at.x + frame.cx * at.scale, y: at.y + frame.cy * at.scale };
  await page.mouse.dblclick(middle.x, middle.y);
  await expect.poll(() => page.evaluate(() => window.__editor.state().cropping)).toBe(pic);
  await page.mouse.down();
  await page.mouse.move(middle.x - 40, middle.y - 20, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__editor.state().cropping)).toBeNull();
  const now = await node(page, pic);
  expect((now.focus as { x: number }).x).toBeGreaterThan((was.focus as { x: number }).x);
  expect(await live(page)).toEqual(frame);
  await kept(page, id, p);
  await page.keyboard.press(`${mod}+z`);
  await expect.poll(async () => (await node(page, pic)).focus).toEqual(was.focus);
});

for (const [w, h] of [[1440, 900], [1280, 720], [1100, 700]] as const) {
  test(`at ${w} × ${h} the bar is one row, over the canvas and never over the post`, async ({ page, request }) => {
    await page.setViewportSize({ width: w, height: h });
    const id = await postOf(request, 'rail-timeline');
    const [p] = (await openPost(page, id)) as [string];
    const all = await page.evaluate((x) => window.__editor.ids(x), p);
    const has = (n: N | null) => !!n?.runs;
    const text = await (async () => { for (const x of all) if (has(await node(page, x))) return x; throw new Error('no text'); })();
    // The fullest bar: a text that was moved, with its settings open beside it.
    await choose(page, [text]);
    await page.keyboard.press('ArrowRight');
    await saved(page);
    await page.getByRole('toolbar', { name: 'Selected part' }).getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('region', { name: 'Style' })).toBeVisible();
    const bar = page.getByRole('toolbar', { name: 'Selected part' });
    await expect(bar).toBeVisible();
    const at = await pageAt(page);
    const b = (await bar.boundingBox())!;
    expect(b.height).toBeLessThan(56);
    expect(b.y + b.height).toBeLessThanOrEqual(at.y + 1);
    const canvas = (await page.locator('[data-rail]').boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(canvas.x);
    expect(b.x + b.width).toBeLessThanOrEqual(canvas.x + canvas.width + 1);
  });
}

test('an old carousel: every page opens and can be changed, and each undo belongs to its page', async ({ page, request }) => {
  const { id } = await seedProject(request, `Old ${Date.now()}`);
  const pages = await openPost(page, id);
  expect(pages.length).toBeGreaterThan(1);
  for (const p of pages) {
    await pageAt(page, p);
    const before = await boxes(page, p);
    const [part] = await page.evaluate((x) => window.__editor.ids(x), p);
    await choose(page, [part!]);
    await page.keyboard.press('Shift+ArrowRight');
    expect(changes(before, await boxes(page, p)).length).toBeGreaterThan(0);
    await saved(page);
    await page.keyboard.press(`${mod}+z`);
    await expect.poll(async () => changes(before, await boxes(page, p), 0.1)).toEqual([]);
  }
  expect(await notices(page)).toEqual([]);
});

for (const source of oldCarousels()) {
  test(`${source.name} still opens, page by page, and a change is kept`, async ({ page, request }) => {
    const id = await source.make(request);
    const pages = await openPost(page, id);
    for (const p of pages) { await pageAt(page, p); expect(Object.keys(await boxes(page, p)).length).toBeGreaterThan(0); }
    const last = pages.at(-1)!;
    const [part] = await page.evaluate((x) => window.__editor.ids(x), last);
    await choose(page, [part!]);
    await page.keyboard.press('Shift+ArrowRight');
    await saved(page);
    const seen = await boxes(page, last);
    await openPost(page, id);
    await pageAt(page, last);
    expect(changes(seen, await boxes(page, last))).toEqual([]);
    expect(await notices(page)).toEqual([]);
  });
}
