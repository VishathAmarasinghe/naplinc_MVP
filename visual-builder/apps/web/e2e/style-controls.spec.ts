import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { openPanel } from './kit.ts';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

type AnyNode = { id: string; style?: Record<string, string>; runs?: Record<string, unknown>[]; children?: AnyNode[] };
const nodeIn = (root: AnyNode, id: string): AnyNode | undefined => (root.id === id ? root : (root.children ?? []).map((c) => nodeIn(c, id)).find(Boolean));
const saved = async (request: APIRequestContext, projectId: string, id: string) =>
  nodeIn((await (await request.get(`/api/projects/${projectId}`)).json()).design.pages[0].root, id)!;
const version = (page: Page, n: number) => expect(page.getByText(`version ${n}`)).toBeVisible();

test('text controls: alignment, weight, line spacing and letter spacing', async ({ page, request }) => {
  const name = `Text controls ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');
  const style = page.getByRole('region', { name: 'Style' });

  await style.getByRole('button', { name: 'Align centre' }).click();
  await version(page, 2);
  await expect(frame(page).locator('[data-vb-id="n2"]')).toHaveCSS('text-align', 'center');
  await expect(style.getByRole('button', { name: 'Align centre' })).toHaveAttribute('aria-pressed', 'true');

  await style.getByRole('combobox', { name: 'Weight' }).click();
  await page.getByRole('option', { name: 'Black' }).click();
  await version(page, 3);
  await expect(frame(page).locator('[data-vb-id="n2"]')).toHaveCSS('font-weight', '800');

  const line = style.getByRole('slider', { name: 'Line spacing' });
  const before = Number(await line.inputValue());
  await line.focus();
  await page.keyboard.press('ArrowRight');
  await version(page, 4);
  expect(Number((await saved(request, meta.id, 'n2')).style!['line-height'])).toBeCloseTo(before + 0.01, 2);

  const letters = style.getByRole('slider', { name: 'Letter spacing' });
  await letters.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await version(page, 5); // presses that follow each other are one step
  expect((await saved(request, meta.id, 'n2')).style).toMatchObject({ 'text-align': 'center', 'font-weight': '800', 'letter-spacing': '0.01em' });
});

test('selected words: bold, italic and a colour of their own', async ({ page, request }) => {
  const name = `Word styles ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n2"]');
  await clickPart(page, '[data-vb-id="n2"]', { double: true, fx: 0.98 });
  await expect(page.getByTestId('editing')).toHaveText('n2');
  const h1 = frame(page).locator('[data-vb-id="n2"]');
  // Select "key" in the first run.
  await h1.evaluate((el) => {
    const doc = el.ownerDocument;
    const t = el.querySelector('span')!.firstChild as Text;
    const r = doc.createRange();
    r.setStart(t, 4);
    r.setEnd(t, 7);
    doc.getSelection()!.removeAllRanges();
    doc.getSelection()!.addRange(r);
  });
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: 'Bold' }).click();
  await bar.getByRole('button', { name: 'Italic' }).click();
  await bar.getByRole('button', { name: 'Colour', exact: true }).click();
  await page.locator('[data-slot="popover-content"]').getByRole('button', { name: 'Colour Second accent', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('editing')).toHaveText('');
  await version(page, 2);
  expect((await saved(request, meta.id, 'n2')).runs).toEqual([
    { text: 'One ' },
    { text: 'key', bold: true, italic: true, color: '$accent2' },
    { text: ' opens ' },
    { text: 'all your doors', mark: 'accent' },
  ]);
});

test('box controls: arrange, align, gap, padding, corners, background and border', async ({ page, request }) => {
  const name = `Box controls ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n5"]');
  await expect(selection(page)).toHaveText('n5');
  const box = page.getByRole('region', { name: 'Box' });
  const key = frame(page).locator('[data-vb-id="n5"]');

  await box.getByRole('button', { name: 'Stack' }).click();
  await version(page, 2);
  await expect(key).toHaveCSS('flex-direction', 'column');
  await box.getByRole('button', { name: 'Parts centre' }).click();
  await version(page, 3);
  await expect(key).toHaveCSS('align-items', 'center');

  const slide = async (label: string, presses: number) => {
    await box.getByRole('slider', { name: label }).focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
  };
  await slide('Gap', 2);
  await expect.poll(async () => (await saved(request, meta.id, 'n5')).style!.gap).toBe('8px');
  await slide('Padding', 6);
  await expect.poll(async () => (await saved(request, meta.id, 'n5')).style!.padding).toBe('24px');
  await slide('Corner radius', 8);
  await expect.poll(async () => (await saved(request, meta.id, 'n5')).style!['border-radius']).toBe('16px');

  await box.getByRole('button', { name: 'Background Boxes', exact: true }).click();
  await expect.poll(async () => (await saved(request, meta.id, 'n5')).style!['background-color']).toBe('$panel');
  await slide('Border', 3);
  await expect(box.getByRole('button', { name: 'Border colour Accent', exact: true })).toBeVisible();
  await box.getByRole('button', { name: 'Border colour Accent', exact: true }).click();
  await expect.poll(async () => (await saved(request, meta.id, 'n5')).style).toMatchObject({ 'border-width': '3px', 'border-style': 'solid', 'border-color': '$accent' });
  await expect(key).toHaveCSS('border-top-width', '3px');
  await expect(key).toHaveCSS('border-top-left-radius', '16px');

  // Background none removes it again.
  await box.getByRole('button', { name: 'Background none' }).click();
  await expect.poll(async () => (await saved(request, meta.id, 'n5')).style!['background-color']).toBeUndefined();
});

test('page layout: the whole page content moves to the middle', async ({ page, request }) => {
  const name = `Page layout ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await openPanel(page, 'Background');
  await page.getByText('Layout of the page').click();
  const box = page.getByRole('region', { name: 'Box' });
  await expect(box.getByText('Page layout')).toBeVisible();
  await expect(box.getByRole('slider', { name: 'Corner radius' })).toHaveCount(0);
  const top = async () => frame(page).locator('[data-vb-id="n2"]').evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  await box.getByRole('button', { name: 'Parts bottom' }).click();
  await version(page, 2);
  expect((await saved(request, meta.id, 'n1')).style!['justify-content']).toBe('flex-end');
  await expect.poll(top).toBeGreaterThan(before);
});
