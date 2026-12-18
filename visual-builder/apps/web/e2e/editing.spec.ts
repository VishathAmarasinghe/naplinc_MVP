import { expect, test } from '@playwright/test';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

test('click selects the named group, double-click goes inside, Escape clears, Delete removes', async ({ page, request }) => {
  const name = `Select ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');
  await expect(page.getByTestId('selection-box')).toContainText('Headline');

  await clickPart(page, '[data-vb-id="n9"]');
  await expect(selection(page)).toHaveText('n5');
  await clickPart(page, '[data-vb-id="n9"]', { double: true });
  await expect(selection(page)).toHaveText('n9');
  await page.getByRole('button', { name: 'Select parent' }).click();
  await expect(selection(page)).toHaveText('n5');

  await clickPart(page, '[data-vb-item="i21"]');
  await clickPart(page, '[data-vb-item="i21"]', { double: true });
  await expect(selection(page)).toHaveText('n3/i21');

  await page.keyboard.press('Escape');
  await expect(selection(page)).toHaveText('');

  await clickPart(page, '[data-vb-id="n10"]');
  await expect(selection(page)).toHaveText('n10');
  await page.keyboard.press('Delete');
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCount(0);
  await expect(page.getByText('version 2')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCount(1);
});
