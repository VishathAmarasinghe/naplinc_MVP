import { expect, test, type Page } from '@playwright/test';
import { CURVES, DECORATIONS, LINES, PICTURE_FRAMES, PICTURE_GRIDS, SHAPE_GROUPS, SHAPES } from '@vb/schema';
import { boxes, choose, chosen, design, differs, grip, drag, kept, live, node, notices, openPanel, openPost, postWith, saved, type N } from './kit.ts';
import { makePng } from './png.ts';

/** Everything that can be added (phase 2b): it comes, it can be undone, it takes a colour, and the export shows the same. */

const count = async (page: Page) => (await design(page)).pages[0]!.root.children!.length;
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true }).click();
const tab = async (page: Page, name: string) => { await openPanel(page, 'Elements'); await page.getByRole('tab', { name, exact: true }).click(); };
const only = async (page: Page) => { const c = await chosen(page); expect(c).toHaveLength(1); return c[0]!; };
const empty = async (page: Page, request: Parameters<typeof postWith>[0]) => { const id = await postWith(request, 'rail-timeline', []); const [p] = await openPost(page, id) as [string]; return { id, p }; };
const upload = async (page: Page, w: number, h: number) => page.getByLabel('Add image file').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: makePng(w, h, (x, y) => [x % 256, y % 256, 140]) });

test('every shape comes with one click, can be seen, and goes with one undo', async ({ page, request }) => {
  test.setTimeout(150_000);
  const { p } = await empty(page, request);
  await tab(page, 'Shapes');
  const panel = page.getByRole('region', { name: 'Add elements' });
  expect(await panel.locator('.grid button').count()).toBe(SHAPES.length);
  for (const g of SHAPE_GROUPS) {
    const list = SHAPES.filter((s) => s.group === g);
    const buttons = panel.locator('div.space-y-2').filter({ has: page.getByRole('heading', { name: g, exact: true }) }).locator('.grid button');
    expect(await buttons.count()).toBe(list.length);
    for (let i = 0; i < list.length; i++) {
      await buttons.nth(i).click();
      const id = await only(page);
      const b = (await boxes(page, p))[id]!;
      expect(b[2], list[i]!.slug).toBeGreaterThan(60);
      expect(b[3], list[i]!.slug).toBeGreaterThan(60);
      await undo(page);
      await expect.poll(() => count(page), list[i]!.slug).toBe(0);
    }
  }
  expect(await notices(page)).toEqual([]);
});

test('a shape is stretched and recoloured; a line gets longer without its arrow changing, and takes dashes and other ends', async ({ page, request }) => {
  const { id, p } = await empty(page, request);
  await tab(page, 'Shapes');
  await page.getByRole('button', { name: 'Arrow right', exact: true }).click();
  const shape = await only(page);
  const was = await live(page);
  await drag(page, await grip(page, '1,0'), { x: 60, y: 0 });
  const wide = await live(page);
  expect(wide.w).toBeGreaterThan(was.w + 60);
  expect(wide.h).toBeCloseTo(was.h, 0);
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: /^Colour #/ }).click();
  await page.locator('[data-slot="popover-content"]').getByLabel('Colour code').fill('#00AA55');
  await page.locator('[data-slot="popover-content"]').getByLabel('Colour code').press('Enter');
  await expect.poll(async () => JSON.stringify(await node(page, shape))).toContain('#00AA55');
  await page.keyboard.press('Escape');

  await tab(page, 'Lines');
  await page.getByRole('button', { name: 'Line with an arrow', exact: true }).click();
  const line = await only(page);
  const head = async () => (await boxes(page, p))[`${line}n3n1`]!;
  const [h, l] = [await head(), await live(page)];
  await drag(page, await grip(page, '1,0'), { x: 70, y: 0 });
  const [h2, l2] = [await head(), await live(page)];
  expect(l2.w).toBeGreaterThan(l.w + 70);
  expect([h2[2], h2[3]].map(Math.round)).toEqual([h[2], h[3]].map(Math.round));
  expect(h2[0] - h[0]).toBeCloseTo(l2.w - l.w, 0);
  await bar.getByRole('button', { name: 'Kind of line' }).click();
  const pop = page.locator('[data-slot="popover-content"]');
  await pop.getByRole('radio', { name: 'Dashed' }).click();
  await pop.getByRole('radiogroup', { name: 'Left end' }).getByRole('radio', { name: 'Dot' }).click();
  await pop.getByRole('radiogroup', { name: 'Right end' }).getByRole('radio', { name: 'None' }).click();
  await page.keyboard.press('Escape');
  const now = await node(page, line);
  expect(JSON.stringify(now)).toContain('stroke-dasharray');
  expect(now.children!.map((c) => c.id)).toEqual([`${line}n1`, `${line}n2`]);
  await kept(page, id, p);
});

test('lines, decorations, icons and emoji come and go; a second decoration takes another corner', async ({ page, request }) => {
  test.setTimeout(120_000);
  const { p } = await empty(page, request);
  await tab(page, 'Lines');
  for (const l of [...LINES, ...CURVES]) {
    await page.getByRole('button', { name: l.name, exact: true }).click();
    expect((await boxes(page, p))[await only(page)]![2], l.slug).toBeGreaterThan(100);
    await undo(page);
    await expect.poll(() => count(page), l.slug).toBe(0);
  }
  await tab(page, 'Decorations');
  await page.getByRole('button', { name: /^Show all/ }).click();
  for (const d of DECORATIONS) {
    await page.getByRole('region', { name: 'Add elements' }).getByRole('button', { name: d.name, exact: true }).first().click();
    await only(page);
    await undo(page);
    await expect.poll(() => count(page), d.slug).toBe(0);
  }
  const small = DECORATIONS.find((d) => d.w < 600 && !d.line)!;
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: small.name, exact: true }).click();
  const places = Object.entries(await boxes(page, p)).filter(([k]) => /^nx[^n]*$/.test(k)).map(([, b]) => `${b[0] < 300 ? 'l' : 'r'}${b[1] < 400 ? 't' : 'b'}`);
  expect(new Set(places).size).toBe(4);
  await tab(page, 'Emoji');
  await page.getByRole('button', { name: 'Add 🚀' }).click();
  expect(await count(page)).toBe(5);
  await tab(page, 'Icons');
  await page.getByRole('button', { name: /^Icon / }).first().click();
  await expect.poll(() => count(page)).toBe(6);
  expect(await notices(page)).toEqual([]);
});

test('texts and ready groups', async ({ page, request }) => {
  const { id, p } = await empty(page, request);
  await openPanel(page, 'Text');
  await page.getByRole('button', { name: 'Add a title' }).click();
  await page.keyboard.type('Typed at once');
  await page.keyboard.press('Escape');
  await expect.poll(async () => JSON.stringify(await design(page))).toContain('Typed at once');
  await openPanel(page, 'Text');
  const groups = page.locator('div.space-y-2').filter({ has: page.getByRole('heading', { name: 'Ready groups' }) }).locator('.grid button');
  const n = await groups.count();
  for (let i = 0; i < n; i++) {
    const before = await count(page);
    await groups.nth(i).click();
    await expect.poll(() => count(page)).toBe(before + 1);
    const b = (await boxes(page, p))[await only(page)]!;
    expect(b[0], `group ${i}`).toBeGreaterThanOrEqual(0);
    expect(b[0] + b[2], `group ${i}`).toBeLessThanOrEqual(1080);
    if (i < n - 1) { await undo(page); await expect.poll(() => count(page)).toBe(before); }
  }
  await kept(page, id, p);
});

test('every infographic block comes in the middle with its own ids, can be made narrower, and goes with one undo', async ({ page, request }) => {
  test.setTimeout(90_000);
  const { id, p } = await empty(page, request);
  await tab(page, 'Infographics');
  const buttons = page.getByRole('region', { name: 'Add elements' }).locator('.grid button');
  expect(await buttons.count()).toBe(10);
  for (let i = 0; i < 10; i++) {
    await buttons.nth(i).click();
    const b = (await boxes(page, p))[await only(page)]!;
    expect(b[1], `block ${i}`).toBeGreaterThanOrEqual(0);
    expect(b[1] + b[3], `block ${i}`).toBeLessThanOrEqual(1350);
    await undo(page);
    await expect.poll(() => count(page), `block ${i}`).toBe(0);
  }
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  const items = (await design(page)).pages[0]!.root.children!.map((c) => JSON.stringify(c.data).match(/"id":"[^"]+"/g)!);
  expect(new Set(items.flat()).size).toBe(items.flat().length);
  const was = await live(page);
  await drag(page, await grip(page, '1,0'), { x: -60, y: 0 });
  expect((await live(page)).w).toBeLessThan(was.w - 60);
  await kept(page, id, p);
});

test('frames wait for a picture; a click fills them one after the other; corners are set with a slider; the export is the same', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(150_000);
  const { id, p } = await empty(page, request);
  await openPanel(page, 'Photos');
  await page.getByRole('button', { name: `Grid ${PICTURE_GRIDS.find((g) => g.slug === 'four')!.name}` }).click();
  expect(await chosen(page)).toHaveLength(4);
  await expect(page.getByText('The next picture goes into the empty frame')).toBeVisible();
  await upload(page, 600, 400);
  const kids = async () => (await design(page)).pages[0]!.root.children as (N & { asset?: string })[];
  await expect.poll(async () => (await kids()).filter((k) => k.asset === 'empty').length).toBe(3);
  for (const left of [2, 1, 0]) {
    await page.getByRole('button', { name: 'Add picture 1' }).click();
    await expect.poll(async () => (await kids()).filter((k) => k.asset === 'empty').length).toBe(left);
  }
  expect(await kids()).toHaveLength(4);
  const first = (await kids())[0]!.id;
  await choose(page, [first]);
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: 'Corners' }).click();
  await page.locator('[data-slot="popover-content"]').getByRole('slider', { name: 'Round corners' }).fill('60');
  const radius = () => page.evaluate(([a, b]) => { const e = window.__editor.element(a!, b!)!; return e.ownerDocument.defaultView!.getComputedStyle(e).borderTopLeftRadius; }, [p, first]);
  await expect.poll(radius).toBe('60px');
  await page.keyboard.press('Escape');
  await undo(page);
  await expect.poll(radius).toBe('0px');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect.poll(radius).toBe('60px');
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);

  // Every frame, each with a picture, is drawn by the export as on the canvas.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
  await page.keyboard.press('Delete');
  await expect.poll(() => count(page)).toBe(0);
  await openPanel(page, 'Photos');
  for (const f of PICTURE_FRAMES) {
    await page.getByRole('button', { name: `Frame ${f.name.toLowerCase()}`, exact: true }).click();
    const made = await only(page);
    await page.getByRole('button', { name: 'Add picture 1' }).click();
    await expect.poll(async () => (await node(page, made)).asset, f.slug).toBe('a1');
    expect(await differs(page, request, browser, baseURL!, id), f.slug).toBeLessThan(0.002);
    await choose(page, [made]);
    await page.keyboard.press('Delete');
    await expect.poll(() => count(page)).toBe(0);
  }
  await saved(page);
  expect(await notices(page)).toEqual([]);
});
