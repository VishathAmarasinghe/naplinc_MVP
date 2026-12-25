import { expect, test, type Page } from '@playwright/test';
import { boxes, changes, choose, chosen, click, design, drag, grip, kept, live, mod, near, node, notices, on, openPanel, openPosition, openPost, pageAt, postWith, saved, type Boxes, type N } from './kit.ts';

/** Several parts at once, turning, layers, copies, versions: taken over from the carousel editor. */

const TEXT = { 'font-family': 'var(--font-body)', 'line-height': '1.2', margin: '0', color: '$ink' };

let id: string;
let page1: string;

/** One page with parts whose places are known. */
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

test.beforeEach(async ({ page, request }) => {
  id = await postWith(request, 'rail-timeline', PARTS);
  [page1] = (await openPost(page, id)) as [string];
});
test.describe.configure({ timeout: 60_000 });

const bar = (page: Page) => page.getByRole('toolbar', { name: 'Selected part' });
const menu = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: false }).first();
const undoTo = async (page: Page, was: Boxes, times = 1) => {
  for (let i = 0; i < times; i++) await page.keyboard.press(`${mod}+z`);
  expect(changes(was, await boxes(page, page1), 0.1), 'after undo').toEqual([]);
};

test('several parts: Shift and a click, a frame over empty space, move and scale together', async ({ page }) => {
  const at = await pageAt(page);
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
  // Begun beside the page, over both boxes.
  const [a, b] = [on(at, -30, 150), on(at, 420, 300)];
  await drag(page, a, { x: b.x - a.x, y: b.y - a.y });
  expect((await chosen(page)).sort()).toEqual(['na1', 'na2']);
  const f = await live(page);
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
  await kept(page, id, page1);
});

test('a panel with everything in it is scaled by its corner; its side only lets it grow', async ({ page }) => {
  const at = await pageAt(page);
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
  await kept(page, id, page1);
});

test('a group is selected, moved and copied as one; a double click goes into it', async ({ page }) => {
  const at = await pageAt(page);
  await choose(page, ['na1', 'na2']);
  await page.locator('[data-part-menu]').getByRole('button', { name: 'Group' }).click();
  await click(page, at, 800, 100);
  expect(await chosen(page)).toEqual([]);
  expect(await page.evaluate(() => window.__editor.state().ground)).toBe(true);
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
  await kept(page, id, page1);
});

test('turning: steps of 1°, with Shift of 15°, a typed angle; the middle stays, and it can still be moved', async ({ page }) => {
  const at = await pageAt(page);
  await click(page, at, 200, 260);
  const f = await live(page);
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
  const t = await live(page);
  near([t.cx, t.cy, t.w, t.h, t.angle], [f.cx, f.cy, f.w, f.h, 30], 'turned');
  expect((await node(page, 'na1')).angle).toBe(30);
  await openPosition(page);
  await page.getByLabel('Angle').fill('-12');
  await page.getByLabel('Angle').press('Enter');
  const u = await live(page);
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
  await kept(page, id, page1);
});

test('align and spread: one part to the page, several to each other', async ({ page }) => {
  await pageAt(page);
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
  await kept(page, id, page1);
});

test('Alt and a drag makes a copy, Escape takes it back; copy, cut and paste', async ({ page }) => {
  const at = await pageAt(page);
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
  const look = (x: string) => page.evaluate(([q, y]) => { const c = getComputedStyle(window.__editor.element(q!, y!)!); return [c.fontSize, c.fontFamily, c.color, c.lineHeight, c.width]; }, [page1, x]);
  const a = await look('na6');
  await page.keyboard.press(`${mod}+c`);
  await page.keyboard.press(`${mod}+v`);
  const [pasted] = await chosen(page);
  expect(pasted).not.toBe('na6');
  const b = await look(pasted!);
  expect(b.slice(0, 4)).toEqual(a.slice(0, 4));
  expect(Math.abs(parseFloat(b[4]!) - parseFloat(a[4]!))).toBeLessThan(1);
  const { [pasted!]: _new, ...after } = await boxes(page, page1);
  expect(changes(was, after, 0.1)).toEqual([]);
  // Cut takes it away, and pasted it is back.
  await page.keyboard.press(`${mod}+x`);
  expect(await boxes(page, page1)).not.toHaveProperty(pasted!);
  await page.keyboard.press(`${mod}+v`);
  expect(await chosen(page)).toHaveLength(1);
  await kept(page, id, page1);
});

test('a shape out of a drawing can be copied too', async ({ page }) => {
  await pageAt(page);
  await choose(page, ['na9']);
  const was = await boxes(page, page1);
  await page.keyboard.press(`${mod}+d`);
  const [copy] = await chosen(page);
  const now = await boxes(page, page1);
  const words = (await node(page, copy!));
  expect(words.tag).toBe('svg');
  const inner = words.children!.find((c) => c.runs)!;
  near(now[inner.id]!, [was.na9![0] + 24, was.na9![1] + 24, was.na9![2], was.na9![3]], 'the copy', 1.5);
  await kept(page, id, page1);
});

test('layers: over and under each other, the list, hide, lock, rename', async ({ page }) => {
  const at = await pageAt(page);
  await choose(page, ['na2']);
  await openPosition(page);
  await page.getByLabel('X', { exact: true }).fill('250');
  await page.getByLabel('X', { exact: true }).press('Enter');
  const top = () => page.evaluate(([p]) => { const e = window.__editor.element(p!, 'na1')!; return e.ownerDocument.elementFromPoint(275, 290)!.closest('[data-vb-id]')!.getAttribute('data-vb-id'); }, [page1]);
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
  await kept(page, id, page1);
});

test('the right-click menu fits what is under the pointer', async ({ page }) => {
  const at = await pageAt(page);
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
  await expect(menu(page, 'Change background')).toBeVisible();
  await page.getByRole('menuitemcheckbox', { name: 'Show margins' }).click();
  await expect(page.locator('[data-margins]')).toBeVisible();
  await kept(page, id, page1);
});

test('the background is selected by a click on the empty page and gets a colour', async ({ page }) => {
  const at = await pageAt(page);
  await click(page, at, 800, 100);
  await page.getByRole('button', { name: 'Background colour' }).click();
  await page.getByLabel('Colour code').fill('#12AB34');
  await page.getByLabel('Colour code').press('Enter');
  expect((await design(page)).pages[0]!.background.some((l) => l.type === 'solid' && l.color === '#12AB34')).toBe(true);
  await kept(page, id, page1);
});

test('lists: every line is an item while typing, and lines can be joined again', async ({ page }) => {
  const at = await pageAt(page);
  const p = on(at, 200, 725);
  await page.mouse.dblclick(p.x, p.y);
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('one');
  await page.getByRole('region', { name: 'Style' }).getByRole('button', { name: 'List with numbers' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await page.keyboard.press('Enter');
  await page.keyboard.type('three');
  const lines = () => page.evaluate(([q]) => Array.from(window.__editor.element(q!, 'na3')!.querySelectorAll('[data-vb-line]')).map((l) => l.textContent), [page1]);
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
  await page.getByRole('region', { name: 'Style' }).getByRole('button', { name: 'Underline' }).click();
  await page.keyboard.press('Escape');
  expect((await node(page, 'na3')).runs!.map((r) => r.text).join('')).toBe('one\ntwothree');
  expect(await lines()).toEqual(['one', 'twothree']);
  await kept(page, id, page1);
});

test('a text that is anchored at the bottom grows up', async ({ page }) => {
  const at = await pageAt(page);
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
  await bar(page).getByRole('button', { name: 'Larger' }).click();
  const big = (await boxes(page, page1)).na3!;
  near([big[1] + big[3]], [y + h], 'the lower edge after a new size');
  await kept(page, id, page1);
  await page.waitForTimeout(100);
});

test('words in a drawing are typed in a box over them', async ({ page }) => {
  const at = await pageAt(page);
  await choose(page, ['na9']);
  const f = await live(page);
  const p = on(at, f.cx, f.cy);
  await page.mouse.dblclick(p.x, p.y);
  const input = page.getByLabel('Words in the drawing');
  await expect(input).toHaveValue('inside');
  await input.fill('changed');
  await input.press('Enter');
  expect((await node(page, 'na9')).runs).toEqual([{ text: 'changed' }]);
  await page.keyboard.press(`${mod}+z`);
  expect((await node(page, 'na9')).runs).toEqual([{ text: 'inside' }]);
  await kept(page, id, page1);
});

test('an older version can be brought back, and that can be undone', async ({ page }) => {
  await pageAt(page);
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
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(async () => Object.keys(await boxes(page, page1))).not.toContain('na3');
  await saved(page);
  expect(await notices(page)).toEqual([]);
});
