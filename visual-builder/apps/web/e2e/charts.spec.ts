import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { chartSample, tableSample, type ChartData, type TableData } from '@vb/blocks';
import { boxes, click, design, differs, drag, grip, kept, live, near, node, notices, openPanel, openPost, pageAt, postOf, postWith, saved, type N } from './kit.ts';

/** Charts and tables: added by hand, drawn from what is typed, the same in the export. */

const parts = async (page: Page) => (await design(page)).pages[0]!.root.children ?? [];
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true }).click();
const dataOf = async <T>(page: Page, id = 'n90') => (await node(page, id)).data as T;
const block = (kind: 'chart' | 'table', design: string, data: unknown, at = { x: 110, y: 200, w: 860 }): N => ({ id: 'n90', type: 'block', block: kind, design, data, position: { ...at, z: 5, home: { parentId: 'n1', afterId: null } } });
const start = async (page: Page, request: APIRequestContext, list: N[] = []) => {
  const id = await postWith(request, 'rail-timeline', list);
  const p = (await openPost(page, id))[0]!;
  return { id, p };
};
const pick = (page: Page, id = 'n90') => page.evaluate((x) => window.__editor.select(x), id).then(() => page.getByRole('button', { name: 'Edit', exact: true })).then(async (b) => { if (await b.getAttribute('aria-pressed') !== 'true') await b.click(); });
const cell = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const paste = (page: Page, name: string, text: string) => cell(page, name).evaluate((el, t) => { (el as HTMLElement).focus(); const d = new DataTransfer(); d.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
const bars = (page: Page) => page.evaluate(() => { const d = (document.querySelector('[data-slide] iframe') as HTMLIFrameElement).contentDocument!; return [...d.querySelectorAll('[data-vb-id="n90"] [data-bar]')].map((b) => (b as HTMLElement).offsetHeight); });

for (const [panel, count] of [['Charts', 12], ['Tables', 6]] as const) test(`${panel}: each comes in the middle, the panel stays, one undo takes it away`, async ({ page, request }) => {
  test.setTimeout(120_000);
  const { id, p } = await start(page, request);
  await openPanel(page, panel);
  const buttons = page.getByRole('region', { name: `Add ${panel.toLowerCase()}` }).locator('.grid button');
  await expect(buttons).toHaveCount(count);
  await page.screenshot({ path: `/private/tmp/claude-501/s/916918515510/scratchpad/look-${panel}.png` });
  for (let i = 0; i < count; i++) {
    await buttons.nth(i).click();
    await expect.poll(async () => (await parts(page)).length).toBe(1);
    const b = (await boxes(page, p))[(await parts(page))[0]!.id]!;
    expect(b[1], `${i}`).toBeGreaterThanOrEqual(0);
    expect(Math.abs(b[1] + b[3] / 2 - 675), `${i}`).toBeLessThan(3);
    await expect(buttons.first()).toBeVisible();
    await undo(page);
    await expect.poll(async () => (await parts(page)).length).toBe(0);
  }
  await buttons.first().click();
  await kept(page, id, p);
  expect(await notices(page)).toEqual([]);
});

test('a number typed into the table changes the chart at once, and one undo brings it back', async ({ page, request }) => {
  const { id, p } = await start(page, request, [block('chart', 'column', chartSample('column'))]);
  await pick(page);
  const was = await bars(page);
  await cell(page, 'Number of row 1').click();
  await page.keyboard.type('76');
  await expect.poll(async () => (await dataOf<ChartData>(page)).items[0]!.values[0]).toBe(76); // before it is left
  const now = await bars(page);
  expect(now[0]! / now[4]!).toBeCloseTo(2, 1);
  await page.keyboard.press('Enter');
  await expect(cell(page, 'Number of row 2')).toBeFocused();
  await page.keyboard.type('abc');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('alert')).toContainText('“abc” is not a number');
  expect((await dataOf<ChartData>(page)).items[1]!.values[0]).toBe(19);
  await undo(page);
  await expect.poll(() => bars(page)).toEqual(was);
  await kept(page, id, p);
});

test('cells of a sheet are pasted, the kind changes and keeps them, what cannot be drawn is refused', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(120_000);
  const { id, p } = await start(page, request, [block('chart', 'grouped', chartSample('grouped'))]);
  await pick(page);
  await paste(page, 'Name of row 1', 'Month\tA\tB\tC\nJan\t1,200\t-300\t50\nFeb\t2\t3\t4\nMar\t900\t800\t700\nApr\t1\t2\t3');
  await expect.poll(async () => (await dataOf<ChartData>(page)).items.map((i) => i.values)).toEqual([[1200, -300, 50], [2, 3, 4], [900, 800, 700], [1, 2, 3]]);
  await expect(page.getByRole('note').filter({ hasText: 'the scale is shown instead' })).toBeVisible();
  const kinds = page.getByRole('region', { name: 'Chart', exact: true }).getByRole('group', { name: 'Kind of chart' });
  await kinds.getByRole('button', { name: 'Several lines' }).click();
  await expect.poll(async () => (await node(page, 'n90')).design).toBe('lines');
  await kinds.getByRole('button', { name: 'Pie', exact: true }).click(); // only the first column, which has nothing below zero
  await expect.poll(async () => (await node(page, 'n90')).design).toBe('pie');
  expect((await dataOf<ChartData>(page)).series).toHaveLength(3);
  await cell(page, 'Number 1 of row 1').fill('-5');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('alert')).toContainText('below zero');
  expect((await dataOf<ChartData>(page)).items[0]!.values[0]).toBe(1200);
  for (let i = 5; i <= 6; i++) await page.getByRole('button', { name: 'Add row' }).click();
  await expect(page.getByRole('button', { name: 'Add row' })).toBeDisabled();
  await expect(page.getByText('at most 6 rows')).toBeVisible();
  await expect(kinds.getByRole('button', { name: 'Columns', exact: true })).toBeVisible();
  await kept(page, id, p);
  expect(await notices(page)).toEqual([]);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
});

test('the bar has the kinds and the colours; a chart gets higher and wider with its handles', async ({ page, request }) => {
  const { id, p } = await start(page, request, [block('chart', 'column', chartSample('column'))]);
  await pick(page);
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: 'Kind of chart' }).click();
  await page.locator('[data-slot=popover-content]').getByRole('button', { name: 'Rows', exact: true }).click();
  await expect.poll(async () => (await node(page, 'n90')).design).toBe('row');
  await page.keyboard.press('Escape');
  await pick(page);
  const [box, frame] = [(await boxes(page, p)).n90!, await live(page)];
  await drag(page, await grip(page, '0,1'), { x: 0, y: 60 });
  const now = await live(page);
  expect(now.h).toBeGreaterThan(frame.h + 60);
  near([(await boxes(page, p)).n90![1]], [box[1]], 'the top stays');
  expect((await dataOf<ChartData>(page)).size).toBe(28);
  await drag(page, await grip(page, '1,0'), { x: -60, y: 0 });
  expect((await live(page)).w).toBeLessThan(frame.w - 60);
  await page.getByRole('region', { name: 'Chart', exact: true }).getByRole('button', { name: 'Colour of All bars' }).click();
  await page.locator('[data-slot=popover-content]').getByRole('button', { name: 'Colour Second accent' }).first().click();
  await expect.poll(async () => (await dataOf<ChartData>(page)).series[0]!.color).toBe('$accent2');
  await kept(page, id, p);
});

test('a table: cells, header, columns, marks, limits, style', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(120_000);
  const { id, p } = await start(page, request, [block('table', 'plain', tableSample('plain'))]);
  await pick(page);
  await cell(page, 'Row 1, column 2').fill('Nobody');
  await cell(page, 'Header of column 1').fill('Task');
  await cell(page, 'Row 2, column 3').click();
  await page.getByRole('button', { name: 'Put a tick' }).click();
  await page.getByRole('radio', { name: 'Middle' }).click();
  await page.getByRole('checkbox', { name: 'Make this column stand out' }).check();
  // All columns can be seen without scrolling.
  expect(await page.getByRole('group', { name: 'Cells of the table' }).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect.poll(() => dataOf<TableData>(page)).toMatchObject({ columns: [{ name: 'Task' }, {}, { align: 'center', strong: true }], rows: [{ cells: ['Collect ideas', 'Nobody', '20 min'] }, { cells: ['Write the draft', 'Maya', '✓'] }, {}, {}] });
  await page.getByRole('button', { name: 'Column to the left' }).click();
  await expect.poll(async () => (await dataOf<TableData>(page)).rows[1]!.cells).toEqual(['Write the draft', '✓', 'Maya']);
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  for (let i = 0; i < 6; i++) await bar.getByRole('button', { name: 'Add row' }).click();
  for (let i = 0; i < 3; i++) await bar.getByRole('button', { name: 'Add column' }).click();
  await expect(bar.getByRole('button', { name: 'At most 10 rows' })).toBeDisabled();
  await expect(bar.getByRole('button', { name: 'At most 6 columns' })).toBeDisabled();
  await expect(page.getByText('at most 10 rows')).toBeVisible();
  await page.getByRole('region', { name: 'Table', exact: true }).getByRole('button', { name: 'Striped rows' }).click();
  await expect.poll(async () => (await node(page, 'n90')).design).toBe('striped');
  await kept(page, id, p);
  expect(await notices(page)).toEqual([]);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
});

test('a point double-clicked on the page is the row that is worked on; Delete takes it, but not the last ones a line needs', async ({ page, request }) => {
  const chart = chartSample('line');
  const { p } = await start(page, request, [block('chart', 'line', { ...chart, items: chart.items.slice(0, 3) })]);
  const at = await pageAt(page, p);
  const [x, y, w, h] = (await boxes(page, p)).n90!;
  const press = async (nth: number, of: number) => { await click(page, at, x + (w * (nth + 0.5)) / of, y + h * 0.7, { clickCount: 2 }); };
  await press(1, 3);
  await expect.poll(() => page.evaluate(() => window.__editor.state().item)).toBe('r2');
  await expect(page.locator('[role=row][aria-current=true]').getByRole('textbox', { name: 'Name of row 2' })).toBeVisible();
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await dataOf<ChartData>(page)).items.map((i) => i.id)).toEqual(['r1', 'r3']);
  await press(0, 2);
  await expect.poll(() => page.evaluate(() => window.__editor.state().item)).toBe('r1');
  await expect(page.getByRole('button', { name: 'Remove row' })).toBeDisabled();
  await page.keyboard.press('Delete');
  await expect.poll(() => notices(page)).toContain('This needs all the items it has.');
  expect((await dataOf<ChartData>(page)).items).toHaveLength(2);
  await saved(page);
});

test('a template with a chart: its numbers are typed in, and the export shows them', async ({ page, request, browser, baseURL }) => {
  const id = await postOf(request, 'ranked-bars-report');
  const p = (await openPost(page, id))[0]!;
  const chart = (function find(n: N): N | undefined { return n.block === 'chart' ? n : (n.children ?? []).map(find).find(Boolean); })((await design(page)).pages[0]!.root)!;
  await pick(page, chart.id);
  const width = () => page.evaluate((x) => ((document.querySelector('[data-slide] iframe') as HTMLIFrameElement).contentDocument!.querySelectorAll(`[data-vb-id="${x}"] [data-bar]`)[1] as HTMLElement).offsetWidth, chart.id);
  const was = await width();
  await cell(page, 'Number of row 2').fill('41');
  await expect.poll(width).toBeGreaterThan(was * 1.7);
  await kept(page, id, p);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
});
