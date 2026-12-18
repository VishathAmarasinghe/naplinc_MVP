import { expect, test } from '@playwright/test';

test('create a carousel project, reload, it is selected and listed', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.dismiss();
  });
  const name = `E2E carousel ${Date.now()}`;
  await page.goto('/');
  await expect(page.getByTestId('canvas-panel')).toBeVisible();
  await expect(page.getByTestId('chat-panel')).toBeVisible();

  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Carousel').check();
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toBeHidden();

  const picker = page.getByLabel('Project');
  await expect(picker.locator('option:checked')).toHaveText(name);
  await expect(page.getByTestId('canvas-panel')).toContainText('carousel');

  await page.reload();
  await expect(picker.locator('option:checked')).toHaveText(name);
  await expect(picker.locator('option', { hasText: name })).toHaveCount(1);
  await expect(page.getByLabel('Scenario')).toBeDisabled();

  const canvas = await page.getByTestId('canvas-panel').boundingBox();
  const chat = await page.getByTestId('chat-panel').boundingBox();
  expect(Math.round((canvas!.width / (canvas!.width + chat!.width)) * 100)).toBe(60);
  expect(dialogs).toEqual([]);
});
