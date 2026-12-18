import { expect, test, type Page } from '@playwright/test';

const picker = (page: Page) => page.getByRole('combobox', { name: 'Project' });

async function choose(page: Page, name: string) {
  await picker(page).click();
  await page.getByRole('option', { name }).click();
}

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
  await dialog.getByRole('radio', { name: 'Carousel' }).check();
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toBeHidden();

  await expect(picker(page)).toContainText(name);
  await expect(page.getByTestId('canvas-panel')).toContainText('carousel');

  await page.reload();
  await expect(picker(page)).toContainText(name);
  await picker(page).click();
  await expect(page.getByRole('option', { name })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox', { name: 'Scenario' })).toBeDisabled();

  const canvas = await page.getByTestId('canvas-panel').boundingBox();
  const chat = await page.getByTestId('chat-panel').boundingBox();
  expect(Math.round((canvas!.width / (canvas!.width + chat!.width)) * 100)).toBe(60);
  expect(dialogs).toEqual([]);
});

test('switch between two projects with the picker', async ({ page, request }) => {
  const a = await (await request.post('/api/projects', { data: { name: `Alpha ${Date.now()}`, format: 'single' } })).json();
  const b = await (await request.post('/api/projects', { data: { name: `Beta ${Date.now()}`, format: 'carousel' } })).json();
  await page.goto('/');
  await choose(page, a.name);
  await expect(page.getByTestId('canvas-panel')).toContainText(a.name);
  await expect(page.getByTestId('canvas-panel')).toContainText('single');
  await choose(page, b.name);
  await expect(page.getByTestId('canvas-panel')).toContainText(b.name);
  await expect(page.getByTestId('canvas-panel')).toContainText('carousel');
});
