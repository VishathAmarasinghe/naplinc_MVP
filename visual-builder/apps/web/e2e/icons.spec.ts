import { expect, test } from '@playwright/test';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

test('S18: every icon on a growth timeline exists; replacing one by search saves tabler:<name>', async ({ page, request }) => {
  const name = `Icons ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  const f = frame(page);
  await expect(f.getByText('all your doors')).toBeVisible();
  await expect(f.locator('[data-vb-id="n3"] [data-vb-item] svg')).toHaveCount(2);
  await expect(f.locator('[data-vb-missing-icon]')).toHaveCount(0);

  await clickPart(page, '[data-vb-item="i20"]');
  await clickPart(page, '[data-vb-item="i20"]', { double: true });
  await expect(selection(page)).toHaveText('n3/i20');
  const item = page.getByRole('listitem', { name: 'Item 1' });
  await expect(item).toHaveAttribute('aria-current', 'true');
  await item.getByRole('button', { name: 'Icon: tabler:search' }).click();
  await page.getByRole('textbox', { name: 'Search icons' }).fill('growth');
  const picker = page.getByRole('dialog', { name: 'Choose icon' });
  const first = picker.getByRole('button').first();
  await expect(first).toBeVisible();
  const chosen = (await first.getAttribute('aria-label'))!;
  expect(chosen).toMatch(/^tabler:[a-z0-9-]+$/);
  await first.click();
  await expect(page.getByText('version 2')).toBeVisible();
  const saved = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[1];
  expect(saved.data.items[0].icon).toBe(chosen);
  await expect(f.locator('[data-vb-id="n3"] [data-vb-item="i20"] svg')).toHaveCount(1);
  await expect(f.locator('[data-vb-missing-icon]')).toHaveCount(0);
});

test('an icon part is replaced through the icon panel', async ({ page, request }) => {
  const name = `Icon node ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n6"]');
  await clickPart(page, '[data-vb-id="n6"]', { double: true });
  await expect(selection(page)).toHaveText('n6');
  await page.getByRole('region', { name: 'Icon' }).getByRole('button', { name: 'Icon: tabler:key' }).click();
  await page.getByRole('textbox', { name: 'Search icons' }).fill('lock');
  await page.getByRole('dialog', { name: 'Choose icon' }).getByRole('button', { name: 'tabler:lock', exact: true }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  const key = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[3].children[0];
  expect(key.icon).toBe('tabler:lock');
});
