import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { boxes, copyOf, drag, openCarousel, openPanel, openPosition, openSlide, saved, type Boxes } from './kit';

/** Phase 2: several parts at once, turning, layers, copies, new parts, slides and versions. */

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const TEXT = { 'font-family': 'var(--font-body)', 'line-height': '1.2', margin: '0', color: '$ink' };

type N = { id: string; children?: N[]; runs?: { text: string }[]; name?: string; style?: Record<string, string>; group?: string; angle?: number; hidden?: true; pinned?: true; [k: string]: unknown };
type D = { pages: { id: string; root: N; background: { type: string; color?: string }[] }[] };

let id: string;
let page1: string;
let pages: string[];

/** One slide with parts whose places are known. */
const PARTS: N[] = [
  { id: 'na1', tag: 'div', name: 'Box A', style: { position: 'absolute', left: '100px', top: '200px', width: '200px', height: '120px', background: '$accent', border: '4px solid #112233' } },
  { id: 'na2', tag: 'div', name: 'Box B', style: { position: 'absolute', left: '400px', top: '260px', width: '100px', height: '100px', background: '#336699', 'border-radius': '20px' } },
  { id: 'na3', tag: 'p', name: 'Words', style: { ...TEXT, position: 'absolute', left: '100px', top: '700px', width: '420px', 'font-size': '40px' }, runs: [{ text: 'First line of words' }] },
  { id: 'na4', tag: 'div', name: 'Card', style: { position: 'absolute', left: '560px', top: '600px', width: '400px', padding: '30px', background: '#DDEEFF', 'border-radius': '24px', display: 'flex', 'flex-direction': 'column', gap: '20px' }, children: [
    { id: 'na5', tag: 'p', name: 'Card title', style: { ...TEXT, 'font-size': '48px' }, runs: [{ text: 'Card title' }] },
    { id: 'na6', tag: 'p', name: 'Card text', style: { ...TEXT, 'font-size': '1.5em' }, runs: [{ text: 'Some more words that take two lines' }] },
    { id: 'na7', tag: 'svg', name: 'Drawing', attrs: { viewBox: '0 0 100 40' }, style: { width: '200px', height: '80px' }, children: [
      { id: 'na8', tag: 'rect', attrs: { x: '5', y: '5', width: '90', height: '30', fill: '#AA3355' } }, { id: 'na9', tag: 'text', attrs: { x: '20', y: '25', 'font-size': '12', fill: '#FFFFFF' }, runs: [{ text: 'inside' }] },
    ] },
  ] },
];

async function setUp(page: Page, request: APIRequestContext): Promise<void> {
  id = await copyOf(request, 'Template winding-road-map');
  const { design, meta } = await (await request.get(`/api/projects/${id}`)).json() as { design: D; meta: { head: number } };
  const [p] = design.pages;
  const ops = [
    ...p!.root.children!.map((c) => ({ op: 'delete', id: c.id })),
    ...[...PARTS].reverse().map((node) => ({ op: 'insert', parentId: p!.root.id, afterId: null, node })),
  ];
  const res = await request.post(`/api/projects/${id}/ops`, { data: { baseVersion: meta.head, author: 'user', ops } });
  expect(res.status(), await res.text()).toBe(200);
  pages = await openCarousel(page, id);
  page1 = pages[0]!;
}
test.beforeEach(({ page, request }) => setUp(page, request));
test.describe.configure({ timeout: 60_000 });

const design = (page: Page): Promise<D> => page.evaluate(() => window.__carousel.state().view.design as unknown as D);
const find = (n: N, x: string): N | null => (n.id === x ? n : (n.children ?? []).map((c) => find(c, x)).find(Boolean) ?? null);
const node = async (page: Page, x: string, p = page1): Promise<N> => find((await design(page)).pages.find((q) => q.id === p)!.root, x)!;
const chosen = (page: Page) => page.evaluate(() => window.__carousel.state().chosen);
const choose = (page: Page, ids: string[]) => page.evaluate((x) => window.__carousel.choose(x), ids);
const frame = (page: Page) => page.evaluate(() => window.__carousel.live().frame!);
const notices = (page: Page) => page.evaluate(() => window.__carousel.state().notices.map((n) => n.text));
type At = { x: number; y: number; scale: number };
const on = (at: At, x: number, y: number) => ({ x: at.x + x * at.scale, y: at.y + y * at.scale });
const click = async (page: Page, at: At, x: number, y: number, o: Parameters<Page['mouse']['click']>[2] = {}) => { const p = on(at, x, y); await page.mouse.click(p.x, p.y, o); };
const grip = async (page: Page, which: string) => { const b = (await page.locator(`[data-handle="${which}"]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const menu = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: false }).first();
const near = (a: number[], b: number[], what: string, by = 1) => a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${what}: ${a.map(Math.round)} should be ${b.map(Math.round)}`).toBeLessThan(by));
/** Nothing is lost by saving and opening again, and nothing had to be told to the user. */
async function kept(page: Page, p = page1): Promise<void> {
  await saved(page);
  expect(await notices(page)).toEqual([]);
  const before = await boxes(page, p);
  await openCarousel(page, id);
  const now = await boxes(page, p);
  expect(Object.keys(now).sort()).toEqual(Object.keys(before).sort());
  for (const [k, a] of Object.entries(before)) near(now[k]!, a, `${k} after reload`);
}
const undoTo = async (page: Page, was: Boxes, times = 1) => {
  for (let i = 0; i < times; i++) await page.keyboard.press(`${mod}+z`);
  const now = await boxes(page, page1);
  expect(Object.keys(now).sort()).toEqual(Object.keys(was).sort());
  for (const [k, a] of Object.entries(was)) near(now[k]!, a, `${k} after undo`, 0.1);
};

test('several parts: Shift and a click, a frame over empty space, move and scale together', async ({ page }) => {
  const at = await openSlide(page, page1);
  const was = await boxes(page, page1);
  await click(page, at, 200, 260);
  await page.keyboard.down('Shift');
  await click(page, at, 450, 310);
  await page.keyboard.up('Shift');
  expect(await chosen(page)).toEqual(['na1', 'na2']);
  await page.keyboard.down('Shift');
  await click(page, at, 450, 310);
  await page.keyboard.up('Shift');
  expect(await chosen(page)).toEqual(['na1']);
  await page.keyboard.press('Escape');
  // Begun beside the slide, over both boxes.
  const [a, b] = [on(at, -30, 150), on(at, 420, 300)];
  await drag(page, a, { x: b.x - a.x, y: b.y - a.y });
  expect((await chosen(page)).sort()).toEqual(['na1', 'na2']);
  const f = await frame(page);
  near([f.cx, f.cy, f.w, f.h], [300, 280, 400, 160], 'the box around both');

  const from = on(at, 200, 260);
  await page.keyboard.down(mod);
  await drag(page, from, { x: 40 * at.scale, y: 60 * at.scale });
  await page.keyboard.up(mod);
  let now = await boxes(page, page1);
  near(now.na1!, [140, 260, 200, 120], 'A moved');
  near(now.na2!, [440, 320, 100, 100], 'B moved');

  expect(await page.locator('[data-handle="1,0"]').count()).toBe(0);
  await drag(page, await grip(page, '1,1'), { x: 200 * at.scale, y: 80 * at.scale });
  now = await boxes(page, page1);
  near(now.na1!, [140, 260, 300, 180], 'A scaled');
  near(now.na2!, [590, 350, 150, 150], 'B scaled');
  expect((await node(page, 'na1')).style!.border).toContain('4px');
  await undoTo(page, was, 2);
  await page.keyboard.press(`${mod}+Shift+z`);
  await page.keyboard.press(`${mod}+Shift+z`);
  await kept(page);
  // Over the edge of the slide beside it: that one must not open.
  await openSlide(page, pages[1]!);
  const l = page.locator(`[data-slide="${pages[1]}"]`);
  const box = (await l.boundingBox())!;
  await drag(page, { x: box.x + box.width + 30, y: box.y + box.height - 5 }, { x: -box.width, y: -box.height + 20 });
  expect((await chosen(page)).length).toBeGreaterThan(1);
  expect(await page.evaluate(() => window.__carousel.state().pageId)).toBe(pages[1]);
});

test('a panel with everything in it is scaled by its corner; its side only lets it grow', async ({ page }) => {
  const at = await openSlide(page, page1);
  await choose(page, ['na4']);
  const was = await boxes(page, page1);
  const k = 1.25;
  const [, , w, h] = was.na4!;
  await drag(page, await grip(page, '1,1'), { x: w * (k - 1) * at.scale, y: h * (k - 1) * at.scale });
  const now = await boxes(page, page1);
  const real = now.na4![2] / w;
  expect(real).toBeCloseTo(k, 1);
  const [x0, y0] = was.na4!;
  for (const x of ['na4', 'na5', 'na6', 'na7', 'na8', 'na9']) {
    const [a, b] = [was[x]!, now[x]!];
    near(b, [x0 + (a[0] - x0) * real, y0 + (a[1] - y0) * real, a[2] * real, a[3] * real], x, x === 'na9' ? 2.5 : 1.5); // letters in a drawing are measured in whole pixels
  }
  await undoTo(page, was);
  const side = await grip(page, '1,0');
  await page.keyboard.down(mod);
  await drag(page, side, { x: 60 * at.scale, y: 0 });
  await page.keyboard.up(mod);
  const wide = await boxes(page, page1);
  expect(wide.na4![2]).toBeCloseTo(w + 60, 0);
  expect(wide.na5![3]).toBeCloseTo(was.na5![3], 0);
  await kept(page);
});

test('a group is selected, moved and copied as one; a double click goes into it', async ({ page }) => {
  const at = await openSlide(page, page1);
  await choose(page, ['na1', 'na2']);
  await page.locator('[data-part-menu]').getByRole('button', { name: 'Group' }).click();
  await click(page, at, 800, 100);
  expect(await chosen(page)).toEqual([]);
  expect(await page.evaluate(() => window.__carousel.state().ground)).toBe(true);
  await click(page, at, 200, 260);
  expect((await chosen(page)).sort()).toEqual(['na1', 'na2']);
  const p = on(at, 450, 310);
  await page.mouse.dblclick(p.x, p.y);
  expect(await chosen(page)).toEqual(['na2']);
  await click(page, at, 200, 260);
  expect(await chosen(page)).toEqual(['na1']);
  await page.keyboard.press('Escape');
  expect((await chosen(page)).sort()).toEqual(['na1', 'na2']);
  await page.keyboard.press(`${mod}+d`);
  const copies = await chosen(page);
  expect(copies).toHaveLength(2);
  const [a, b] = [await node(page, copies[0]!), await node(page, copies[1]!)];
  expect(a.group).toBeTruthy();
  expect(a.group).toBe(b.group);
  expect(a.group).not.toBe((await node(page, 'na1')).group);
  await page.keyboard.press(`${mod}+Shift+g`);
  expect((await node(page, copies[0]!)).group).toBeUndefined();
  await kept(page);
});

test('turning: steps of 1°, with Shift of 15°, a typed angle; the middle stays, and it can still be moved', async ({ page }) => {
  const at = await openSlide(page, page1);
  await click(page, at, 200, 260);
  const f = await frame(page);
  const g = await grip(page, 'turn');
  const c = on(at, f.cx, f.cy);
  const r = g.y - c.y;
  const to = (deg: number) => ({ x: c.x - Math.sin((deg * Math.PI) / 180) * r, y: c.y + Math.cos((deg * Math.PI) / 180) * r });
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(to(33).x, to(33).y, { steps: 4 });
  await expect(page.locator('[data-angle]')).toHaveText('33°');
  await page.keyboard.down('Shift');
  await page.mouse.move(to(32).x, to(32).y, { steps: 2 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const t = await frame(page);
  near([t.cx, t.cy, t.w, t.h, t.angle], [f.cx, f.cy, f.w, f.h, 30], 'turned');
  expect((await node(page, 'na1')).angle).toBe(30);
  await openPosition(page);
  await page.getByLabel('Angle').fill('-12');
  await page.getByLabel('Angle').press('Enter');
  const u = await frame(page);
  near([u.cx, u.cy, u.angle], [f.cx, f.cy, -12], 'typed');
  await page.getByLabel('X', { exact: true }).fill('300');
  await page.getByLabel('X', { exact: true }).press('Enter');
  expect((await boxes(page, page1)).na1![0]).toBeCloseTo(300, 0);
  // Words in a row turn too, and their neighbours stay.
  await choose(page, ['na5']);
  const was = await boxes(page, page1);
  await page.getByLabel('Angle').fill('8');
  await page.getByLabel('Angle').press('Enter');
  const now = await boxes(page, page1);
  near(now.na6!, was.na6!, 'the neighbour');
  await kept(page);
});

test('align and spread: one part to the slide, several to each other', async ({ page }) => {
  await openSlide(page, page1);
  await choose(page, ['na1']);
  await openPosition(page);
  await page.getByRole('button', { name: 'Centre edge' }).click();
  expect((await boxes(page, page1)).na1![0]).toBeCloseTo(440, 0);
  await choose(page, ['na1', 'na2']);
  await page.getByRole('button', { name: 'Top edge' }).click();
  let b = await boxes(page, page1);
  expect(b.na2![1]).toBeCloseTo(b.na1![1], 0);
  await page.keyboard.press(`${mod}+z`);
  await page.keyboard.press(`${mod}+z`);
  await choose(page, ['na1', 'na2', 'na4']);
  await page.getByRole('button', { name: 'Spread side by side' }).click();
  b = await boxes(page, page1);
  expect(b.na2![0] - (b.na1![0] + b.na1![2])).toBeCloseTo(b.na4![0] - (b.na2![0] + b.na2![2]), 0);
  await kept(page);
});

test('Alt and a drag makes a copy, Escape takes it back; copy and paste also to another slide', async ({ page }) => {
  const at = await openSlide(page, page1);
  const was = await boxes(page, page1);
  await click(page, at, 700, 640);
  const from = on(at, 700, 640);
  await page.keyboard.press('Escape');
  await choose(page, ['na4']);
  await page.keyboard.down('Alt');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 150, from.y - 100, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.keyboard.up('Alt');
  expect(await boxes(page, page1)).toEqual(was);
  await choose(page, ['na4']);
  await page.keyboard.down('Alt');
  await drag(page, from, { x: -200 * at.scale, y: 300 * at.scale });
  await page.keyboard.up('Alt');
  const [copy] = await chosen(page);
  const now = await boxes(page, page1);
  near(now.na4!, was.na4!, 'the original');
  expect(now[copy!]![2]).toBeCloseTo(was.na4![2], 0);
  expect(now[copy!]![3]).toBeCloseTo(was.na4![3], 0);
  await undoTo(page, was);

  // Words out of a stack: the look they took over from around them goes along.
  await choose(page, ['na6']);
  const look = (p: string, x: string) => page.evaluate(([q, y]) => { const c = getComputedStyle(window.__carousel.element(q!, y!)!); return [c.fontSize, c.fontFamily, c.color, c.lineHeight, c.width]; }, [p, x]);
  const a = await look(page1, 'na6');
  await page.keyboard.press(`${mod}+c`);
  await openSlide(page, pages[1]!);
  const there = await boxes(page, pages[1]!);
  await page.keyboard.press(`${mod}+v`);
  const [pasted] = await chosen(page);
  const b = await look(pages[1]!, pasted!);
  expect(b.slice(0, 4)).toEqual(a.slice(0, 4));
  expect(Math.abs(parseFloat(b[4]!) - parseFloat(a[4]!))).toBeLessThan(1);
  const after = await boxes(page, pages[1]!);
  near(after[pasted!]!.slice(0, 2), was.na6!.slice(0, 2), 'the same place on the other slide');
  for (const [k, v] of Object.entries(there)) near(after[k]!, v, `${k} on the other slide`, 0.1);
  await kept(page, pages[1]!);
});

test('a shape out of a drawing can be copied too', async ({ page }) => {
  await openSlide(page, page1);
  await choose(page, ['na9']);
  const was = await boxes(page, page1);
  await page.keyboard.press(`${mod}+d`);
  const [copy] = await chosen(page);
  const now = await boxes(page, page1);
  const words = (await node(page, copy!));
  expect(words.tag).toBe('svg');
  const inner = words.children!.find((c) => c.runs)!;
  near(now[inner.id]!, [was.na9![0] + 24, was.na9![1] + 24, was.na9![2], was.na9![3]], 'the copy', 1.5);
  await kept(page);
});

test('layers: over and under each other, the list, hide, lock, rename', async ({ page }) => {
  const at = await openSlide(page, page1);
  await choose(page, ['na2']);
  await openPosition(page);
  await page.getByLabel('X', { exact: true }).fill('250');
  await page.getByLabel('X', { exact: true }).press('Enter');
  const top = () => page.evaluate(([p]) => { const e = window.__carousel.element(p!, 'na1')!; return e.ownerDocument.elementFromPoint(275, 290)!.closest('[data-vb-id]')!.getAttribute('data-vb-id'); }, [page1]);
  expect(await top()).toBe('na2');
  const was = await boxes(page, page1);
  await page.keyboard.press(`${mod}+BracketLeft`);
  expect(await top()).toBe('na1');
  await page.keyboard.press(`${mod}+BracketRight`);
  expect(await top()).toBe('na2');
  await openPanel(page, 'Layers');
  const list = page.getByRole('list', { name: 'Layers' });
  await list.locator('[data-layer="na1"]').dragTo(list.locator('[data-layer="na4"]'));
  expect(await top()).toBe('na1');
  // The card is a stack: its parts change their layer without changing their place.
  await choose(page, ['na5']);
  await page.keyboard.press(`${mod}+Alt+BracketRight`);
  for (const [k, v] of Object.entries(await boxes(page, page1))) near(v, was[k]!, k, 0.6);

  await list.locator('[data-layer="na4"]').hover();
  await page.getByRole('button', { name: 'Hide Card', exact: true }).click();
  await click(page, at, 750, 625);
  expect(await chosen(page)).toEqual([]);
  await page.getByRole('button', { name: 'Show Card', exact: true }).click();
  await choose(page, ['na1']);
  await page.keyboard.press('Alt+Shift+KeyL');
  const before = await boxes(page, page1);
  await drag(page, on(at, 120, 300), { x: 60, y: 60 });
  await choose(page, ['na1']);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(700);
  near((await boxes(page, page1)).na1!, before.na1!, 'locked', 0.1);
  await page.locator('[data-part-menu]').getByRole('button', { name: 'Unlock' }).click();
  await list.locator('[data-layer="na1"]').getByText('Box A').dblclick();
  await page.getByLabel('Name of the part').fill('Big box');
  await page.getByLabel('Name of the part').press('Enter');
  expect((await node(page, 'na1')).name).toBe('Big box');
  expect(await notices(page)).toEqual([]);
  await kept(page);
});

test('the right-click menu fits what is under the pointer', async ({ page }) => {
  const at = await openSlide(page, page1);
  await click(page, at, 200, 260, { button: 'right' });
  expect(await chosen(page)).toEqual(['na1']);
  await menu(page, 'Duplicate').click();
  expect(await chosen(page)).toHaveLength(1);
  expect((await chosen(page))[0]).not.toBe('na1');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.keyboard.press(`${mod}+z`);
  // Style from one box to another.
  await click(page, at, 200, 260, { button: 'right' });
  await menu(page, 'Copy style').click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await click(page, at, 450, 310);
  const b = await node(page, 'na2');
  expect(b.style!.background).toBe('$accent');
  expect(b.style!.border).toBe('4px solid #112233');
  expect(b.style!['border-radius']).toBeUndefined();
  expect(b.style!.width).toBe('100px');
  await click(page, at, 800, 100, { button: 'right' });
  await expect(menu(page, 'Add an empty slide')).toBeVisible();
  await page.getByRole('menuitemcheckbox', { name: 'Show margins' }).click();
  await expect(page.locator('[data-margins]')).toBeVisible();
  await kept(page);
});

test('the background is selected by a click on the empty slide and gets a colour', async ({ page }) => {
  const at = await openSlide(page, page1);
  await click(page, at, 800, 100);
  await page.getByRole('button', { name: 'Background colour' }).click();
  await page.getByLabel('Colour code').fill('#12AB34');
  await page.getByLabel('Colour code').press('Enter');
  expect((await design(page)).pages[0]!.background.some((l) => l.type === 'solid' && l.color === '#12AB34')).toBe(true);
  await kept(page);
});

test('lists: every line is an item while typing, and lines can be joined again', async ({ page }) => {
  const at = await openSlide(page, page1);
  const p = on(at, 200, 725);
  await page.mouse.dblclick(p.x, p.y);
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('one');
  await page.getByRole('button', { name: 'List with numbers' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await page.keyboard.press('Enter');
  await page.keyboard.type('three');
  const lines = () => page.evaluate(([q]) => Array.from(window.__carousel.element(q!, 'na3')!.querySelectorAll('[data-vb-line]')).map((l) => l.textContent), [page1]);
  expect(await lines()).toEqual(['one', 'two', 'three']);
  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  expect(await lines()).toEqual(['one', 'twothree']);
  await page.keyboard.press('Escape');
  const n = await node(page, 'na3');
  expect(n.list).toBe('number');
  expect(n.runs!.map((r) => r.text).join('')).toBe('one\ntwothree');
  await page.mouse.dblclick(p.x, p.y);
  await page.keyboard.press(`${mod}+A`);
  await page.getByRole('button', { name: 'Underline' }).click();
  await page.keyboard.press('Escape');
  expect((await node(page, 'na3')).runs!.map((r) => r.text).join('')).toBe('one\ntwothree');
  expect(await lines()).toEqual(['one', 'twothree']);
  await kept(page);
});

test('a text that is anchored at the bottom grows up', async ({ page }) => {
  const at = await openSlide(page, page1);
  await click(page, at, 200, 725);
  await openPosition(page);
  await page.getByRole('radio', { name: 'Grows up' }).click();
  const [x, y, , h] = (await boxes(page, page1)).na3!;
  const p = on(at, 200, 725);
  await page.mouse.dblclick(p.x, p.y);
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('Now many more words that need at least three lines to stand in this box');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  const now = (await boxes(page, page1)).na3!;
  expect(now[3]).toBeGreaterThan(h * 1.8);
  near([now[0], now[1] + now[3]], [x, y + h], 'the lower edge');
  await page.getByRole('button', { name: 'Larger' }).click();
  const big = (await boxes(page, page1)).na3!;
  near([big[1] + big[3]], [y + h], 'the lower edge after a new size');
  await kept(page);
  await page.waitForTimeout(100);
});

test('words in a drawing are typed in a box over them', async ({ page }) => {
  const at = await openSlide(page, page1);
  await choose(page, ['na9']);
  const f = await frame(page);
  const p = on(at, f.cx, f.cy);
  await page.mouse.dblclick(p.x, p.y);
  const input = page.getByLabel('Words in the drawing');
  await expect(input).toHaveValue('inside');
  await input.fill('changed');
  await input.press('Enter');
  expect((await node(page, 'na9')).runs).toEqual([{ text: 'changed' }]);
  await page.keyboard.press(`${mod}+z`);
  expect((await node(page, 'na9')).runs).toEqual([{ text: 'inside' }]);
  await kept(page);
});

test('new parts: text, shapes, lines, icons and pictures, in the look of the carousel', async ({ page, request }) => {
  await openSlide(page, page1);
  const add = async (name: string) => { await openPanel(page, 'Elements'); await page.getByRole('button', { name, exact: true }).click(); };
  await add('Add a title');
  await page.keyboard.type('Hello');
  await page.keyboard.press('Escape');
  const [title] = await chosen(page);
  const t = await node(page, title!);
  expect(t.runs).toEqual([{ text: 'Hello' }]);
  expect(t.style!['font-family']).toBe('var(--font-heading)');
  for (const s of ['Box', 'Circle', 'Arrow']) {
    await add(s);
    await page.waitForTimeout(50);
    const [x] = await chosen(page);
    near([(await frame(page)).cx, (await frame(page)).cy], [540, 675], s, 4);
    expect((await node(page, x!)).id).toBe(x);
  }
  await openPanel(page, 'Elements');
  await page.getByLabel('Search icons').fill('key');
  await page.getByRole('button', { name: /^Icon .*key/ }).first().click();
  await expect.poll(async () => (await node(page, (await chosen(page))[0]!)).type).toBe('icon');
  expect(await page.evaluate(([p]) => window.__carousel.element(p!, window.__carousel.state().chosen[0]!)!.querySelector('svg') !== null, [page1])).toBe(true);
  const png = await (await request.get(`/api/projects/${id}/cover`)).body();
  await openPanel(page, 'Pictures');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload a picture' }).click();
  await (await chooser).setFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: png });
  await expect.poll(async () => (await node(page, (await chosen(page))[0]!)).type).toBe('image');

  // The picture inside its frame.
  const at = await openSlide(page, page1);
  const [pic] = await chosen(page);
  const p = on(at, 540, 675);
  await page.mouse.dblclick(p.x, p.y);
  expect(await page.evaluate(() => window.__carousel.state().cropping)).toBe(pic);
  await page.getByLabel('Zoom').first().fill('2');
  const place = (await boxes(page, page1))[pic!]!;
  await page.waitForTimeout(100);
  await drag(page, p, { x: 60, y: 40 });
  const n = await node(page, pic!);
  expect((n.focus as { x: number }).x).toBeLessThan(0.5);
  near((await boxes(page, page1))[pic!]!, place, 'the frame', 0.1);
  await page.getByRole('button', { name: 'Done' }).click();
  await openPosition(page);
  await page.getByRole('radio', { name: 'Oval' }).click();
  await page.getByRole('button', { name: 'Flip' }).click();
  expect((await node(page, pic!)).flip).toBe(true);
  await kept(page);
});

test('slides: add, duplicate, move and delete; the numbers follow; cover and closing stay', async ({ page }) => {
  await openSlide(page, pages[1]!);
  const strip = page.getByRole('navigation', { name: 'Slides' });
  const slides = async () => (await design(page)).pages.map((p) => p.id);
  const was = JSON.stringify((await design(page)).pages);
  await strip.getByRole('button', { name: 'Add a slide' }).click();
  let now = await slides();
  expect(now).toHaveLength(pages.length + 1);
  const added = now[2]!;
  expect(await page.evaluate(() => window.__carousel.state().pageId)).toBe(added);
  await expect(page.locator(`[data-slide="${added}"] [data-active-layer]`)).toBeVisible();
  await strip.getByRole('button', { name: 'Slide 2', exact: true }).click({ button: 'right' });
  await menu(page, 'Duplicate slide').click();
  now = await slides();
  expect([now.length, now[1], now[3]]).toEqual([pages.length + 2, pages[1], added]);
  const copy = now[2]!;
  await expect(page.getByRole('menu')).toHaveCount(0);
  await strip.getByRole('button', { name: 'Slide 3', exact: true }).dragTo(strip.getByRole('button', { name: 'Slide 4', exact: true }));
  now = await slides();
  expect(now.slice(1, 4)).toEqual([pages[1], added, copy]);
  await strip.getByRole('button', { name: 'Slide 1', exact: true }).click({ button: 'right' });
  await expect(menu(page, 'Delete slide')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await strip.getByRole('button', { name: 'Slide 3', exact: true }).click({ button: 'right' });
  await menu(page, 'Delete slide').click();
  now = await slides();
  expect(now).not.toContain(added);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Undo' }).click();
  expect(JSON.stringify((await design(page)).pages)).toBe(was);
  await saved(page);
  expect(await notices(page)).toEqual([]);
});

test('an older version can be brought back, and that can be undone', async ({ page }) => {
  await openSlide(page, page1);
  await choose(page, ['na1', 'na2']);
  await page.keyboard.press('Delete');
  await saved(page);
  await choose(page, ['na3']);
  await page.keyboard.press('Delete');
  await saved(page);
  await page.getByRole('button', { name: 'Versions' }).click();
  const list = page.locator('[data-version]');
  await expect(list.first()).toContainText('This one is open');
  await expect.poll(() => list.nth(1).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth), { timeout: 30_000 }).toBeGreaterThan(100);
  await list.nth(2).getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(Object.keys(await boxes(page, page1))).toEqual(expect.arrayContaining(['na1', 'na2', 'na3']));
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => Object.keys(await boxes(page, page1))).not.toContain('na3');
  await saved(page);
  expect(await notices(page)).toEqual([]);
});
