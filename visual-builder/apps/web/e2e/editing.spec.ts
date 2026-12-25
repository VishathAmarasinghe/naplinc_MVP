import { expect, test } from '@playwright/test';
import { clickPart, frame, open, partPoint, seedProject, selection } from './helpers.ts';

test('click selects the text or smallest named part, double-click goes inside, Escape one level up, Delete removes', async ({ page, request }) => {
  const name = `Select ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');
  await expect(page.locator('[data-selection]')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Selected part' }).getByRole('heading', { name: 'Headline' })).toBeVisible();

  // A text is selected itself, an icon by the named part around it.
  await clickPart(page, '[data-vb-id="n9"]');
  await expect(selection(page)).toHaveText('n9');
  await page.keyboard.press('Escape');
  await expect(selection(page)).toHaveText('n5');
  await page.keyboard.press('Escape');
  await expect(selection(page)).toHaveText('');
  await expect(page.getByRole('region', { name: 'Selected part' })).toHaveCount(0);
  await clickPart(page, '[data-vb-id="n6"]');
  await expect(selection(page)).toHaveText('n5');
  await clickPart(page, '[data-vb-id="n6"]', { double: true });
  await expect(selection(page)).toHaveText('n6');

  await clickPart(page, '[data-vb-item="i21"]');
  await expect(selection(page)).toHaveText('n3');
  await clickPart(page, '[data-vb-item="i21"]', { double: true });
  await expect(selection(page)).toHaveText('n3/i21');
  await clickPart(page, '[data-vb-item="i20"]');
  await expect(selection(page)).toHaveText('n3/i20');
  await page.keyboard.press('Escape');
  await expect(selection(page)).toHaveText('n3');

  await clickPart(page, '[data-vb-id="n10"]');
  await expect(selection(page)).toHaveText('n10');
  await page.keyboard.press('Delete');
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCount(0);
  await expect(page.getByText('version 2')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCount(1);
});

test('double-click a title to type; the last word gets its own highlight; what was typed is locked for the agents', async ({ page, request }) => {
  const name = `Text ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  await clickPart(page, '[data-vb-id="n2"]');
  await clickPart(page, '[data-vb-id="n2"]', { double: true, fx: 0.98 });
  await expect(page.getByTestId('editing')).toHaveText('n2');
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await expect(bar).toBeVisible();
  const h1 = frame(page).locator('[data-vb-id="n2"]');
  await expect(h1).toHaveAttribute('contenteditable', /true|plaintext-only/);
  await page.keyboard.press('ControlOrMeta+ArrowDown');
  await page.keyboard.type(' today');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft');
  await bar.getByRole('button', { name: 'Highlight the chosen words' }).click();
  await page.locator('[data-slot="popover-content"]').getByRole('button', { name: 'Highlight in the accent colour' }).click();
  await expect(h1.locator('[data-mark="primary"]')).toHaveText('today');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('editing')).toHaveText('');
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  const n2 = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[0];
  expect(n2.runs).toEqual([{ text: 'One key opens ' }, { text: 'all your doors ', mark: 'accent' }, { text: 'today', mark: 'primary' }]);
  expect(n2.locked).toContain('runs');
});

test('a dragged part keeps its place in the row for the others, and goes back to it; Earlier and Later change the order', async ({ page, request }) => {
  const name = `Reorder ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const order = async () => (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children.map((c: { id: string }) => c.id);
  const place = (id: string) => frame(page).locator(`[data-vb-id="${id}"]`).evaluate((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; });

  const [photo, headline] = [await place('n4'), await place('n2')];
  await clickPart(page, '[data-vb-id="n4"]');
  await expect(selection(page)).toHaveText('n4');
  const from = await partPoint(page, '[data-vb-id="n4"]');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y - 90, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText('version 2')).toBeVisible();
  expect(await place('n4')).not.toEqual(photo);
  expect(await place('n2')).toEqual(headline);
  await page.getByRole('button', { name: 'Back to its place' }).first().click();
  await expect(page.getByText('version 3')).toBeVisible();
  expect(await place('n4')).toEqual(photo);
  expect(await order()).toEqual(['n2', 'n3', 'n4', 'n5', 'n7', 'n10']);

  const inRow = page.getByRole('region', { name: 'Order' });
  await inRow.getByRole('button', { name: 'Earlier' }).click();
  await inRow.getByRole('button', { name: 'Earlier' }).click();
  await expect(page.getByText('version 5')).toBeVisible();
  expect(await order()).toEqual(['n4', 'n2', 'n3', 'n5', 'n7', 'n10']);
  await expect(inRow.getByRole('button', { name: 'Earlier' })).toBeDisabled();
  await inRow.getByRole('button', { name: 'Later' }).click();
  await expect(page.getByText('version 6')).toBeVisible();
  expect(await order()).toEqual(['n2', 'n4', 'n3', 'n5', 'n7', 'n10']);
});

test('settings of a text: size, colour of the post, own colour and font', async ({ page, request }) => {
  const name = `Style ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const style = async () => (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[0].style;
  const h1 = frame(page).locator('[data-vb-id="n2"]');

  await clickPart(page, '[data-vb-id="n2"]');
  const panel = page.getByRole('region', { name: 'Style' });
  await expect(panel.getByLabel('Text size')).toHaveValue('72');
  await panel.getByRole('button', { name: 'Larger text' }).click();
  await expect(panel.getByLabel('Text size')).toHaveValue('73');
  await panel.getByLabel('Text size').fill('96');
  await panel.getByLabel('Text size').press('Enter');
  await expect(h1).toHaveCSS('font-size', '96px');

  await panel.getByRole('button', { name: 'Colour Second accent', exact: true }).click();
  await expect.poll(async () => (await style()).color).toBe('$accent2');
  await panel.getByLabel('Colour code').fill('#12345g');
  await panel.getByLabel('Colour code').press('Enter');
  await expect(h1).toHaveCSS('color', 'rgb(91, 75, 219)');
  await panel.getByLabel('Colour code').fill('#123456');
  await panel.getByLabel('Colour code').press('Enter');
  await expect(h1).toHaveCSS('color', 'rgb(18, 52, 86)');

  await panel.getByRole('combobox', { name: 'Font' }).click();
  await page.getByRole('option', { name: 'JetBrains Mono' }).click();
  await expect.poll(async () => (await style())['font-family']).toContain('JetBrains Mono');
});
