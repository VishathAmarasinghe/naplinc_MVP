import { expect, test, type Page } from '@playwright/test';
import { changes, boxes, choose, chosen, kept, live, mod, node, notices, on, openPost, pageAt, postWith, type N } from './kit.ts';

/** The lines of the plan's checklist (section 4.5) that no other test covers. Each change is one undo step. */

const abs = (left: number, top: number, width: number, height: number, more: Record<string, string> = {}) => ({ position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, ...more });
const PARTS: N[] = [
  { id: 'nt1', tag: 'div', name: 'Box', style: abs(100, 200, 240, 180, { background: '$accent' }) },
  { id: 'nt2', tag: 'p', name: 'Words', style: { position: 'absolute', left: '100px', top: '500px', width: '700px', 'font-size': '60px' }, runs: [{ text: 'Some plain words' }] },
  { id: 'nt3', tag: 'svg', name: 'Drawing', attrs: { viewBox: '0 0 200 100' }, style: abs(600, 200, 300, 150), children: [
    { id: 'nt4', tag: 'path', attrs: { d: 'M10 90 L100 10 L150 90', fill: 'none', stroke: '#112233', 'stroke-width': '6' } },
    { id: 'nt5', tag: 'circle', attrs: { cx: '175', cy: '30', r: '15', fill: '#cc3300' } },
  ] },
];
let id = '';
let p = '';
test.beforeEach(async ({ page, request }) => {
  id = await postWith(request, 'rail-timeline', PARTS);
  [p] = (await openPost(page, id)) as [string];
});
const settings = async (page: Page, part: string) => {
  await choose(page, [part]);
  await page.getByRole('toolbar', { name: 'Selected part' }).getByRole('button', { name: 'Edit' }).click();
};
/** What the canvas shows, not only what is saved. */
const css = (page: Page, part: string, key: string) => page.evaluate(([a, b, k]) => { const e = window.__editor.element(a!, b!)!; return e.ownerDocument.defaultView!.getComputedStyle(e).getPropertyValue(k!); }, [p, part, key]);

test('a thin line shows what a click would select; Cmd A selects everything', async ({ page }) => {
  const at = await pageAt(page);
  const q = on(at, 220, 290);
  await page.mouse.move(q.x, q.y);
  await expect.poll(() => page.evaluate(() => !!(window.__editor.live() as unknown as { hover: unknown }).hover)).toBe(true);
  await page.mouse.click(q.x, q.y);
  expect(await chosen(page)).toEqual(['nt1']);
  await page.keyboard.press(`${mod}+a`);
  expect((await chosen(page)).sort()).toEqual(['nt1', 'nt2', 'nt3']);
});

test('Shift keeps a drag on one axis', async ({ page }) => {
  const at = await pageAt(page);
  await choose(page, ['nt1']);
  const was = await live(page);
  const q = on(at, was.cx, was.cy);
  await page.mouse.move(q.x, q.y);
  await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.keyboard.down(mod);
  await page.mouse.move(q.x + 60, q.y + 9, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up(mod);
  await page.keyboard.up('Shift');
  const now = await live(page);
  expect(now.cy).toBeCloseTo(was.cy, 1);
  expect(now.cx - was.cx).toBeCloseTo(60 / at.scale, 0);
});

test('a text gets underline, strike through, capitals and italic; the highlight gets roundness and spread', async ({ page }) => {
  await settings(page, 'nt2');
  const marks = page.getByRole('region', { name: 'Style' }).getByRole('group', { name: 'Marks' });
  const before = JSON.stringify(await node(page, 'nt2'));
  for (const name of ['Underline', 'Strike through', 'Capitals', 'Italic']) {
    await marks.getByRole('button', { name }).click();
    await expect.poll(async () => JSON.stringify(await node(page, 'nt2'))).not.toBe(before);
    await page.keyboard.press(`${mod}+z`);
    await expect.poll(async () => JSON.stringify(await node(page, 'nt2')), name).toBe(before);
  }
  await marks.getByRole('button', { name: 'Capitals' }).click();
  await expect.poll(() => css(page, 'nt2', 'text-transform')).toBe('uppercase');

  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: 'Highlight', exact: true }).click();
  const pop = page.locator('[data-slot="popover-content"]');
  await pop.getByRole('textbox', { name: /code/i }).fill('#ffcc00');
  await pop.getByRole('textbox', { name: /code/i }).press('Enter');
  await pop.getByLabel('Roundness').fill('40');
  await pop.getByLabel('Spread').fill('70');
  await expect.poll(async () => (await node(page, 'nt2')).runs!.map((r) => (r as { highlight?: unknown }).highlight)).toEqual([{ color: expect.stringMatching(/^#ffcc00$/i), radius: 40, spread: 70 }]);
  await kept(page, id, p);
});

test('a box gets a gradient and a pattern and can be mirrored', async ({ page }) => {
  await choose(page, ['nt1']);
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: 'Gradient or pattern' }).click();
  const pop = page.locator('[data-slot="popover-content"]');
  const plain = await css(page, 'nt1', 'background-image');
  await pop.locator('.grid button').first().click();
  await expect.poll(() => css(page, 'nt1', 'background-image')).toContain('gradient');
  await pop.getByRole('button', { name: 'Only the colour' }).click();
  await expect.poll(() => css(page, 'nt1', 'background-image')).toBe(plain);
  await pop.locator('.grid').nth(1).getByRole('button').first().click();
  await expect.poll(() => css(page, 'nt1', 'background-image')).not.toBe(plain);
  await page.keyboard.press('Escape');

  await choose(page, ['nt3']);
  const before = await boxes(page, p);
  await bar.getByRole('button', { name: 'Mirror' }).click();
  // The dot stood at the right of the drawing and is now at its left; the drawing itself stays.
  await expect.poll(async () => (await boxes(page, p)).nt5![0]).toBeLessThan(before.nt5![0] - 100);
  expect(changes({ nt3: before.nt3! }, { nt3: (await boxes(page, p)).nt3! })).toEqual([]);
  await kept(page, id, p);
});

test('every colour and the line thickness of a drawing can be changed', async ({ page }) => {
  await choose(page, ['nt3']);
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: /^Colour #cc3300$/i }).click();
  const code = page.locator('[data-slot="popover-content"]').getByRole('textbox', { name: /code/i });
  await code.fill('#00aa55');
  await code.press('Enter');
  await expect.poll(() => css(page, 'nt5', 'fill')).toBe('rgb(0, 170, 85)');
  await page.keyboard.press('Escape');
  await expect(bar.getByRole('button', { name: /^Colour #112233$/i })).toBeVisible();
  await bar.getByRole('button', { name: 'Line thickness' }).click();
  await page.locator('[data-slot="popover-content"]').getByLabel('Line thickness').fill('14');
  await expect.poll(async () => parseFloat(await css(page, 'nt4', 'stroke-width'))).toBe(14);
  await page.keyboard.press('Escape');
  await kept(page, id, p);
});

test('"Ask in chat" opens the chat about this part, ready to type', async ({ page }) => {
  const chat = page.getByTestId('chat-panel');
  await chat.getByRole('button', { name: /close/i }).click();
  await expect(chat).toBeHidden();
  await choose(page, ['nt2']);
  await page.getByRole('toolbar', { name: 'Selected part' }).getByRole('button', { name: 'Ask in chat' }).click();
  await expect(chat).toBeVisible();
  await expect(chat).toContainText('About: Words');
  await expect(chat.getByRole('textbox', { name: 'Message' })).toBeFocused();
  expect(await notices(page)).toEqual([]);
});
