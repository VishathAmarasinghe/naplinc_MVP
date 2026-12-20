import { expect, test } from '@playwright/test';
import { open, seedProject, selection } from './helpers.ts';

test('export is held back until each text with no fact behind it is edited or accepted, then gives one PNG per page', async ({ page, request }) => {
  const name = `Export ${Date.now()}`;
  const { id } = await seedProject(request, name);
  await open(page, name);
  await page.getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog');
  const exportPng = dialog.getByRole('button', { name: 'Export PNG' });
  // "38% faster" on page 2 and the year in the source line: numbers no approved fact has.
  await expect(dialog.getByTestId('claim')).toHaveCount(2);
  await expect(exportPng).toBeDisabled();
  await expect(dialog.getByTestId('claims-framing')).toContainText('Words written by the agent');

  // Edit opens the part on the canvas.
  const badge = dialog.locator('[data-part="n17"]');
  await expect(badge).toContainText('38% has no approved fact behind it');
  await badge.getByRole('button', { name: 'Edit' }).click();
  await expect(dialog).toBeHidden();
  await expect(selection(page)).toHaveText('n17');
  const ops = [{ op: 'setRuns', id: 'n17', runs: [{ text: 'Faster' }] }];
  expect((await request.post(`/api/projects/${id}/ops`, { data: { baseVersion: 1, author: 'user', ops } })).status()).toBe(200);

  await page.getByRole('button', { name: 'Export' }).click();
  await expect(dialog.getByTestId('claim')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Accept as it is' }).click();
  await expect(dialog.getByTestId('claim')).toHaveAttribute('data-accepted', 'true');
  await exportPng.click();
  const files = dialog.getByRole('list', { name: 'Exported files' }).getByRole('link');
  await expect(files).toHaveCount(2);
  const png = await request.get((await files.first().getAttribute('href'))!);
  expect(png.status()).toBe(200);
  expect((await png.body()).readUInt32BE(16)).toBe(1080);
});
