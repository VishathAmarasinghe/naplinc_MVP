import { expect, test, type Page } from '@playwright/test';
import { copyOf, openCarousel, openPanel, openPosition, openSlide } from './kit';

/** The icons on the left and the one panel beside them. */

test.use({ actionTimeout: 15_000 });

const panel = (page: Page, name: string) => page.getByRole('complementary', { name, exact: true });
const tools = (page: Page) => page.getByRole('navigation', { name: 'Tools' });
const some = (page: Page, pageId: string) => page.evaluate((p) => window.__carousel.ids(p)[0]!, pageId);
const choose = (page: Page, ids: string[]) => page.evaluate((x) => window.__carousel.choose(x), ids);

test('every icon opens its panel, and the same icon closes it', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  await expect(panel(page, 'Templates')).toBeVisible();
  for (const name of ['Colours', 'Fonts', 'Background', 'Brand', 'Elements', 'Pictures', 'Layers', 'Templates']) {
    await openPanel(page, name);
    await expect(panel(page, name)).toBeVisible();
    await expect(tools(page).locator('[aria-expanded="true"]')).toHaveText(name);
    // Only what changes the look asks for which slides; a decoration can be on all of them too.
    await expect(page.getByRole('radiogroup', { name: 'What changes' })).toHaveCount(['Pictures', 'Layers'].includes(name) ? 0 : 1);
  }
  await tools(page).getByRole('button', { name: 'Templates' }).click();
  await expect(page.locator('#side-panel')).toHaveCount(0);
  await expect(tools(page).locator('[aria-expanded="true"]')).toHaveCount(0);
});

test('selecting something leaves the panel alone; Position opens over it and gives it back', async ({ page, request }) => {
  const [first] = await openCarousel(page, await copyOf(request, 'Real 1'));
  await openSlide(page, first!);
  await openPanel(page, 'Colours');
  await choose(page, [await some(page, first!)]);
  await expect(page.getByRole('toolbar', { name: 'Selected part' })).toBeVisible();
  await expect(panel(page, 'Colours')).toBeVisible();
  await openPosition(page);
  await expect(panel(page, 'Position')).toBeVisible();
  await page.getByRole('button', { name: 'Close the panel' }).click();
  await expect(panel(page, 'Colours')).toBeVisible();
  await openPosition(page);
  await choose(page, []);
  await expect(panel(page, 'Colours')).toBeVisible();
  await choose(page, [await some(page, first!)]);
  await expect(panel(page, 'Colours')).toBeVisible();

  // Where no panel was open, none stays behind.
  await tools(page).getByRole('button', { name: 'Colours' }).click();
  await openPosition(page);
  await expect(panel(page, 'Position')).toBeVisible();
  await choose(page, []);
  await expect(page.locator('#side-panel')).toHaveCount(0);
});

test('in a small window one side at a time, and the slide stays in full view', async ({ page, request }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  const [first] = await openCarousel(page, await copyOf(request, 'Real 1'));
  const chat = panel(page, 'Chat');
  await expect(page.locator('#side-panel')).toHaveCount(0);
  await expect(chat).toBeVisible();
  await openPanel(page, 'Fonts');
  await expect(chat).toHaveCount(0);
  const at = await openSlide(page, first!);
  const side = (await panel(page, 'Fonts').boundingBox())!;
  expect(at.x).toBeGreaterThanOrEqual(side.x + side.width);
  expect(at.x + 1080 * at.scale).toBeLessThanOrEqual(1100);
  await page.getByRole('button', { name: 'Show the chat' }).click();
  await expect(chat).toBeVisible();
  await expect(page.locator('#side-panel')).toHaveCount(0);
  await choose(page, [await some(page, first!)]);
  await openPosition(page);
  await expect(chat).toHaveCount(0);
  await choose(page, []);
  await expect(chat).toBeVisible();
});
