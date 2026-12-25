import { expect, test, type Page } from '@playwright/test';
import { boxes, copyOf, drag, openCarousel, openSlide, saved } from './kit';

/** Stretching, typing, styling, and everything that may go wrong between the browser and the server. */

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

test.describe.configure({ timeout: 60_000 });

let id: string;
let pages: string[];
test.beforeEach(async ({ page, request }) => {
  id = await copyOf(request, 'Template winding-road-map');
  pages = await openCarousel(page, id);
});

type At = { x: number; y: number; scale: number };
const frame = (page: Page) => page.evaluate(() => window.__carousel.live().frame!);
const on = (at: At, x: number, y: number) => ({ x: at.x + x * at.scale, y: at.y + y * at.scale });
const state = (page: Page) => page.evaluate(() => { const s = window.__carousel.state(); return { selection: s.selection, editing: s.editing, notices: s.notices.map((n) => n.text), pageId: s.pageId }; });

/** The headline of the first slide, selected by a click. */
async function headline(page: Page): Promise<{ at: At; part: string }> {
  const at = await openSlide(page, pages[0]!);
  const p = on(at, 300, 250);
  await page.mouse.click(p.x, p.y);
  const { selection } = await state(page);
  expect(selection).toBeTruthy();
  return { at, part: selection! };
}
const textOf = (page: Page, part: string) => page.evaluate(([p, x]) => (window.__carousel.element(p!, x!) as HTMLElement | null)?.innerText.trim() ?? null, [pages[0]!, part]);
const css = (page: Page, part: string, key: string) => page.evaluate(([p, x, k]) => getComputedStyle(window.__carousel.element(p!, x!)!).getPropertyValue(k!), [pages[0]!, part, key]);
async function handle(page: Page, which: string, by: { x: number; y: number }): Promise<void> {
  const b = (await page.locator(`[data-handle="${which}"]`).boundingBox())!;
  await page.keyboard.down(mod);
  await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, by);
  await page.keyboard.up(mod);
}
/** The slide looks the same after a reload. */
async function same(page: Page): Promise<void> {
  await saved(page);
  const before = await boxes(page, pages[0]!);
  await openCarousel(page, id);
  const now = await boxes(page, pages[0]!);
  expect(Object.keys(now).sort()).toEqual(Object.keys(before).sort());
  for (const [k, a] of Object.entries(before)) for (const [i, v] of a.entries()) expect(Math.abs(v - now[k]![i]!), `${k} ${a} → ${now[k]}`).toBeLessThan(1);
}

test('the side of a text changes its width, the words flow, the other side stays', async ({ page }) => {
  const { at, part } = await headline(page);
  const f = await frame(page);
  const size = await css(page, part, 'font-size');
  await handle(page, '1,0', { x: -150, y: 0 });
  const g = await frame(page);
  expect(g.w).toBeCloseTo(f.w - 150 / at.scale, 0);
  expect(g.cx - g.w / 2).toBeCloseTo(f.cx - f.w / 2, 0);
  expect(g.cy - g.h / 2).toBeCloseTo(f.cy - f.h / 2, 0);
  expect(g.h).toBeGreaterThan(f.h);
  expect(await css(page, part, 'font-size')).toBe(size);
  await handle(page, '-1,0', { x: 40, y: 0 });
  const k = await frame(page);
  expect(k.cx + k.w / 2).toBeCloseTo(g.cx + g.w / 2, 0);
  // Never narrower than the longest word.
  await handle(page, '1,0', { x: -400, y: 0 });
  const over = await page.evaluate(([p, x]) => { const e = window.__carousel.element(p!, x!) as HTMLElement; return e.scrollWidth - e.clientWidth; }, [pages[0]!, part]);
  expect(over).toBeLessThanOrEqual(1);
  await same(page);
});

test('the corner of a text makes the letters larger and keeps the lines', async ({ page }) => {
  const { part } = await headline(page);
  const f = await frame(page);
  const size = parseFloat(await css(page, part, 'font-size'));
  await handle(page, '1,1', { x: -110, y: -45 });
  const g = await frame(page);
  const k = g.w / f.w;
  expect(k).toBeLessThan(0.85);
  expect(g.h / f.h).toBeCloseTo(k, 1);
  expect(parseFloat(await css(page, part, 'font-size')) / size).toBeCloseTo(k, 1);
  expect(g.cx - g.w / 2).toBeCloseTo(f.cx - f.w / 2, 0);
  expect(g.cy - g.h / 2).toBeCloseTo(f.cy - f.h / 2, 0);
  await same(page);
});

test('typing stays on the slide, is one undo step, and an empty text goes', async ({ page }) => {
  const { at, part } = await headline(page);
  const was = await textOf(page, part);
  const p = on(at, 300, 250);
  await page.mouse.dblclick(p.x, p.y);
  expect((await state(page)).editing).toBe(part);
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('From zero', { delay: 15 });
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.keyboard.type('to a client', { delay: 15 });
  await page.keyboard.press('Escape');
  expect((await state(page)).editing).toBeNull();
  expect(await textOf(page, part)).toBe('From zero\nto a client');
  await saved(page);
  await page.keyboard.press(`${mod}+z`);
  expect(await textOf(page, part)).toBe(was);
  await page.keyboard.press(`${mod}+Shift+z`);
  expect(await textOf(page, part)).toBe('From zero\nto a client');
  await same(page);
  await openSlide(page, pages[0]!);
  await page.evaluate((x) => window.__carousel.select(x), part);
  await page.mouse.dblclick(p.x, p.y);
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  expect(await textOf(page, part)).toBeNull();
  await page.keyboard.press(`${mod}+z`);
  await expect.poll(() => textOf(page, part)).toBe('From zero\nto a client');
});

test('words chosen while typing get a highlight and a colour of their own', async ({ page }) => {
  const { at, part } = await headline(page);
  const p = on(at, 300, 250);
  await page.mouse.dblclick(p.x, p.y);
  await page.mouse.dblclick(on(at, 180, 215).x, on(at, 180, 215).y); // a word
  await expect.poll(() => page.evaluate(() => (window.__carousel.live() as unknown as { words: unknown }).words)).toBeTruthy();
  await page.getByRole('button', { name: 'Highlight the chosen words' }).click();
  await page.getByRole('button', { name: 'Highlight in the accent colour' }).click();
  await page.getByRole('button', { name: 'Italic' }).click();
  await page.getByRole('button', { name: 'Colour', exact: true }).click();
  await expect(page.getByLabel('Colour code')).toHaveCount(1);
  await page.getByLabel('Colour code').fill('#12AB34');
  await page.getByLabel('Colour code').press('Enter');
  await page.waitForTimeout(400);
  const html = () => page.evaluate(([d, x]) => window.__carousel.element(d!, x!)!.innerHTML, [pages[0]!, part]);
  const now = await html();
  expect(now).toContain('mark');
  expect(now.toUpperCase()).toContain('#12AB34');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await same(page);
  expect((await html()).toUpperCase()).toContain('#12AB34');
});

test('the bar changes size, font, alignment and transparency, and undo takes them back', async ({ page }) => {
  const { part } = await headline(page);
  const size = parseFloat(await css(page, part, 'font-size'));
  await page.getByRole('button', { name: 'Larger' }).click();
  await page.getByRole('button', { name: 'Larger' }).click();
  expect(parseFloat(await css(page, part, 'font-size'))).toBe(size + 2);
  await page.getByRole('button', { name: 'Alignment and spacing' }).click();
  await page.getByRole('button', { name: 'Align center' }).click();
  expect(await css(page, part, 'text-align')).toBe('center');
  await page.getByRole('button', { name: 'Font', exact: true }).click();
  await page.getByLabel('Find a font').fill('Playfair Display');
  await page.getByRole('button', { name: 'Playfair Display' }).click();
  expect(await css(page, part, 'font-family')).toContain('Playfair Display');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Transparency' }).click();
  await page.getByLabel('Transparency').last().fill('40');
  expect(Number(await css(page, part, 'opacity'))).toBeCloseTo(0.6);
  await page.keyboard.press('Escape');
  await same(page);
  await page.evaluate((x) => window.__carousel.select(x), part);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(async () => parseFloat(await css(page, part, 'font-size'))).toBe(size); // versions from before the reload come from the server
  expect(await css(page, part, 'font-family')).not.toContain('Playfair Display');
});

test('arrow keys move by one and ten, as one undo step; without a part they change the slide', async ({ page }) => {
  const { part } = await headline(page);
  const a = (await boxes(page, pages[0]!))[part]!;
  for (const k of ['ArrowRight', 'ArrowRight', 'Shift+ArrowDown', 'ArrowUp']) await page.keyboard.press(k);
  const b = (await boxes(page, pages[0]!))[part]!;
  expect([b[0] - a[0], b[1] - a[1]].map(Math.round)).toEqual([2, 9]);
  await page.keyboard.press(`${mod}+z`);
  expect((await boxes(page, pages[0]!))[part]!.map(Math.round)).toEqual(a.map(Math.round));
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  expect((await state(page)).pageId).toBe(pages[1]);
  // The same slide is open after a reload.
  await openCarousel(page, id);
  expect((await state(page)).pageId).toBe(pages[1]);
});

test('a drag snaps to the middle and shows the line; Escape puts the part back', async ({ page }) => {
  const { at, part } = await headline(page);
  const a = (await boxes(page, pages[0]!))[part]!;
  const p = on(at, 300, 250);
  const to = 540 - (a[0] + a[2] / 2);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + to * at.scale + 3, p.y + 60, { steps: 5 });
  await page.waitForTimeout(60);
  expect((await boxes(page, pages[0]!))[part]![0] + a[2] / 2).toBeCloseTo(540, 0);
  expect(await page.locator('[data-guide]').count()).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await boxes(page, pages[0]!))[part]!.map(Math.round)).toEqual(a.map(Math.round));
});

test('closing the tab in the middle of typing and of a nudge keeps both', async ({ page, context }) => {
  const { at, part } = await headline(page);
  const p = on(at, 300, 250);
  await page.mouse.dblclick(p.x, p.y);
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('Half a sentence');
  await page.close({ runBeforeUnload: true }); // at once, without a pause
  const next = await context.newPage();
  await openCarousel(next, id);
  expect(await textOf(next, part)).toBe('Half a sentence');
  await openSlide(next, pages[0]!);
  await next.evaluate((x) => window.__carousel.select(x), part);
  const a = (await boxes(next, pages[0]!))[part]!;
  await next.keyboard.press('Shift+ArrowDown');
  await next.reload();
  await openCarousel(next, id);
  expect((await boxes(next, pages[0]!))[part]![1] - a[1]).toBeCloseTo(10, 0);
});

test('without a connection work goes on, is shown as waiting, and is saved later', async ({ page, context }) => {
  const { at, part } = await headline(page);
  await context.setOffline(true);
  const a = (await boxes(page, pages[0]!))[part]!;
  await page.keyboard.down(mod);
  await drag(page, on(at, 300, 250), { x: 40, y: 60 });
  await page.keyboard.up(mod);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-save="offline"]')).toContainText('waiting');
  const b = (await boxes(page, pages[0]!))[part]!;
  expect(b[1] - a[1]).toBeCloseTo(60 / at.scale + 1, 0);
  await context.setOffline(false);
  await same(page);
});

test('two tabs: both changes stay', async ({ page, context }) => {
  const { part } = await headline(page);
  const other = await context.newPage();
  await openCarousel(other, id);
  await openSlide(other, pages[0]!);
  const foot = await other.evaluate((p) => { const i = window.__carousel.ids(p); return i[i.length - 1]!; }, pages[0]!);
  const f0 = (await boxes(other, pages[0]!))[foot]!;
  await other.evaluate((x) => window.__carousel.select(x), foot);
  await other.keyboard.press('Shift+ArrowUp');
  await saved(other);
  await other.waitForTimeout(900);
  await saved(other);
  const a = (await boxes(page, pages[0]!))[part]!;
  await page.keyboard.press('Shift+ArrowDown');
  await page.waitForTimeout(900);
  await saved(page);
  await openCarousel(page, id);
  const now = await boxes(page, pages[0]!);
  expect(now[part]![1] - a[1]).toBeCloseTo(10, 0);
  expect(now[foot]![1] - f0[1]).toBeCloseTo(-10, 0);
});
