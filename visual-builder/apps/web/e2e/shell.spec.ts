import { expect, test, type Page } from '@playwright/test';
import { clickPart, frame, open, seedProject } from './helpers.ts';
import { openPanel, pageAt } from './kit.ts';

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

  await page.reload();
  await expect(picker(page)).toContainText(name);
  await picker(page).click();
  await expect(page.getByRole('option', { name })).toHaveCount(1);
  await page.keyboard.press('Escape');

  expect(dialogs).toEqual([]);
});

test('the chat is 340px wide, can be dragged from 300 to 560, remembers its width, and can be closed', async ({ page, request }) => {
  const { id } = await (await request.post('/api/projects', { data: { name: `Width ${Date.now()}`, format: 'single' } })).json();
  await page.goto(`/#/p/${id}`);
  const chat = page.getByTestId('chat-panel');
  const width = async () => Math.round((await chat.boundingBox())!.width);
  await expect(chat).toBeVisible();
  expect(await width()).toBe(340);
  const dragTo = async (w: number) => {
    const [grip, view] = [(await page.getByRole('separator', { name: 'Width of the chat' }).boundingBox())!, page.viewportSize()!];
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 200);
    await page.mouse.down();
    await page.mouse.move(view.width - w, grip.y + 200, { steps: 4 });
    await page.mouse.up();
  };
  await dragTo(450);
  expect(Math.abs((await width()) - 450)).toBeLessThanOrEqual(1);
  await page.reload();
  await expect(chat).toBeVisible();
  expect(Math.abs((await width()) - 450)).toBeLessThanOrEqual(1);
  await dragTo(900);
  expect(await width()).toBe(560);
  await dragTo(100);
  expect(await width()).toBe(300);

  await chat.getByLabel('Message').fill('half a wish');
  const before = (await page.getByTestId('canvas-panel').boundingBox())!.width;
  await page.getByRole('button', { name: 'Close the chat' }).click();
  await expect(chat).toBeHidden();
  expect((await page.getByTestId('canvas-panel').boundingBox())!.width).toBe(before + 300);
  await page.getByRole('button', { name: 'Show the chat' }).click();
  await expect(chat.getByLabel('Message')).toHaveValue('half a wish');
});

test('the left side: a click on a part shows its settings, an empty place brings the panel back, a closed one stays closed; under 1280px it lies over the canvas', async ({ page, request }) => {
  const name = `Left ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const left = page.locator('#side-panel');
  await openPanel(page, 'Colours');
  await clickPart(page, '[data-vb-id="n2"]');
  await expect(left).toHaveAttribute('aria-label', 'Selected part');
  await page.keyboard.press('Escape');
  await expect(left).toHaveAttribute('aria-label', 'Colours');
  await page.getByRole('button', { name: 'Close colours' }).click();
  await clickPart(page, '[data-vb-id="n2"]');
  await expect(page.getByRole('toolbar', { name: 'Selected part' })).toBeVisible();
  await expect(left).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(left).toHaveAttribute('aria-label', 'Selected part');

  // A narrow window starts with it closed, and opening it does not move the post.
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.reload();
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await expect(left).toHaveCount(0);
  const at = await pageAt(page);
  await openPanel(page, 'Photos');
  await expect(left).toBeVisible();
  expect(await pageAt(page)).toEqual(at);
});

test('switch between two projects with the picker', async ({ page, request }) => {
  const a = await (await request.post('/api/projects', { data: { name: `Alpha ${Date.now()}`, format: 'single' } })).json();
  const b = await (await request.post('/api/projects', { data: { name: `Beta ${Date.now()}`, format: 'carousel' } })).json();
  await page.goto(`/#/p/${b.id}`);
  await choose(page, a.name);
  await expect(page.getByTestId('canvas-panel')).toContainText(a.name);
  await choose(page, b.name);
  await expect(page.getByTestId('canvas-panel')).toContainText(b.name);
  // Only an old carousel has the strip of its pages.
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeVisible();
});
