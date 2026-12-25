import { expect, test, type Page } from '@playwright/test';

const picker = (page: Page) => page.getByRole('combobox', { name: 'Post' });

async function choose(page: Page, name: string) {
  await picker(page).click();
  await page.getByRole('option', { name }).click();
}

test('create an empty post, reload, it is selected and listed; there is no carousel to choose', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.dismiss();
  });
  const name = `E2E post ${Date.now()}`;
  const first = await (await page.request.post('/api/projects', { data: { name: `First ${Date.now()}`, format: 'single' } })).json();
  await page.goto(`/#/p/${first.id}`);
  await expect(page.getByTestId('canvas-panel')).toBeVisible();
  await expect(page.getByTestId('chat-panel')).toBeVisible();
  await expect(page.getByRole('banner').getByRole('img', { name: 'Naplinc' })).toBeVisible();

  await page.getByRole('button', { name: 'New post' }).click();
  const dialog = page.getByRole('dialog', { name: 'New post' });
  await dialog.getByLabel('Name').fill(name);
  await expect(page.getByText('Carousel', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toBeHidden();

  await expect(picker(page)).toContainText(name);
  await expect(page.getByTestId('canvas-panel')).toContainText('single');

  await page.reload();
  await expect(picker(page)).toContainText(name);
  await picker(page).click();
  await expect(page.getByRole('option', { name })).toHaveCount(1);
  await page.keyboard.press('Escape');

  const canvas = await page.getByTestId('canvas-panel').boundingBox();
  const chat = await page.getByTestId('chat-panel').boundingBox();
  expect(Math.round((canvas!.width / (canvas!.width + chat!.width)) * 100)).toBe(60);
  expect(dialogs).toEqual([]);
});

test('switch between two projects with the picker', async ({ page, request }) => {
  const a = await (await request.post('/api/projects', { data: { name: `Alpha ${Date.now()}`, format: 'single' } })).json();
  const b = await (await request.post('/api/projects', { data: { name: `Beta ${Date.now()}`, format: 'carousel' } })).json();
  await page.goto(`/#/p/${b.id}`);
  await choose(page, a.name);
  await expect(page.getByTestId('canvas-panel')).toContainText(a.name);
  await expect(page.getByTestId('canvas-panel')).toContainText('single');
  await choose(page, b.name);
  await expect(page.getByTestId('canvas-panel')).toContainText(b.name);
  await expect(page.getByTestId('canvas-panel')).toContainText('carousel');
});
