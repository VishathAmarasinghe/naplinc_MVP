import { expect as soon, test } from '@playwright/test';

/** Beside other tests a change here waits behind the previews of new carousels, which the server draws one by one. */
const expect = soon.configure({ timeout: 30_000 });

test('a carousel can be copied, renamed, put in the bin and taken out again', async ({ page }) => {
  await page.goto('/');
  const more = (n: string) => page.getByRole('button', { name: `More for ${n}`, exact: true });
  await more('Real 1').waitFor();
  await more('Real 1').click();
  // Other tests make copies with the same name: this one is known by its id.
  const made = page.waitForResponse((r) => r.url().endsWith('/copy') && r.request().method() === 'POST');
  await page.getByRole('menuitem', { name: 'Copy' }).click();
  const { id } = await (await made).json() as { id: string };
  const name = `Mine ${id}`;
  const mine = page.getByRole('listitem').filter({ has: page.locator(`a[href="/c/${id}"]`) });
  await expect(mine).toHaveCount(1);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await mine.getByRole('button', { name: 'More for Real 1 (copy)' }).click();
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
