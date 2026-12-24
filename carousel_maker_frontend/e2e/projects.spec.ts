import { expect, test } from '@playwright/test';

test('a carousel can be copied, renamed, put in the bin and taken out again', async ({ page }) => {
  await page.goto('/');
  const name = `Mine ${Date.now()}`;
  const more = (n: string) => page.getByRole('button', { name: `More for ${n}`, exact: true });
  await more('Real 1').waitFor();
  const copies = await more('Real 1 (copy)').count(); // of other tests
  await more('Real 1').click();
  await page.getByRole('menuitem', { name: 'Copy' }).click();
  await expect(more('Real 1 (copy)')).toHaveCount(copies + 1);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await more('Real 1 (copy)').first().click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: `Open ${name}` })).toBeVisible();
  await more(name).click();
  await page.getByRole('menuitem', { name: 'Move to bin' }).click();
  await expect(page.getByRole('link', { name: `Open ${name}` })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bin' }).click();
  await page.getByRole('button', { name: `Put ${name} back` }).click();
  await page.getByRole('button', { name: 'Back to your carousels' }).click();
  await page.getByRole('link', { name: `Open ${name}` }).click();
  await expect(page.getByLabel('Name of the carousel')).toHaveValue(name);
});
