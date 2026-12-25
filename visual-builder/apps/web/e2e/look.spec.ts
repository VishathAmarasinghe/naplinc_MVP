import { expect, test, type Page } from '@playwright/test';
import { design, kept, node, notices, openPanel, openPost, postOf, postWith, saved, type N } from './kit.ts';

/** The look of a post (phase 2b): colours, fonts, background, gradients that turn, and what is hard to read. */

type Look = { tokens: Record<string, string>; theme: string; fonts?: Record<string, { family: string }>; pages: { background: ({ type: string } & Record<string, unknown>)[] }[] };
const look = async (page: Page) => (await design(page)) as unknown as Look;
const layers = async (page: Page) => (await look(page)).pages[0]!.background;
const layer = async (page: Page, type: string) => (await layers(page)).find((l) => l.type === type);
const cssOfPage = (page: Page, name: string) => page.evaluate((n) => getComputedStyle((document.querySelector('[data-slide] iframe') as HTMLIFrameElement).contentDocument!.querySelector('[data-vb-page]')!).getPropertyValue(n).trim().toUpperCase(), name);
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true }).click();

test('colours have clear names; pointing at a palette shows it, a click takes it, one undo brings the old one back', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = await openPost(page, id) as [string];
  await openPanel(page, 'Colours');
  const panel = page.getByRole('region', { name: 'Colours of the post' });
  for (const name of ['Background', 'Text', 'Accent', 'Second accent']) await expect(panel.getByRole('button', { name: `Post colour: ${name}`, exact: true })).toBeVisible();
  await panel.getByText('More colours').click();
  await expect(panel.getByRole('button', { name: 'Post colour: Boxes' })).toBeVisible();
  await expect(panel).not.toContainText(/\b(bg|ink|panel|accent2)\b/);

  const before = await look(page);
  const was = await cssOfPage(page, '--bg');
  await panel.getByRole('button', { name: 'Dark', exact: true }).click();
  const palette = panel.getByRole('button', { name: 'Dark 2', exact: true });
  await palette.hover();
  await expect.poll(() => cssOfPage(page, '--bg')).toBe('#1A2E47');
  expect((await look(page)).tokens).toEqual(before.tokens);
  await panel.getByText('Your own colours').hover();
  await expect.poll(() => cssOfPage(page, '--bg')).toBe(was);
  await palette.click();
  await expect.poll(async () => (await look(page)).tokens.bg).toBe('#1A2E47');
  await undo(page);
  await expect.poll(async () => (await look(page)).tokens).toEqual(before.tokens);
  await kept(page, id, p);
});

test('an own colour that is hard to read is said, with one that is not; own palettes are kept for every post', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  await openPost(page, id);
  await openPanel(page, 'Colours');
  const panel = page.getByRole('region', { name: 'Colours of the post' });
  const bg = (await look(page)).tokens.bg!;
  await panel.getByRole('button', { name: 'Post colour: Text', exact: true }).click();
  await page.getByLabel('Colour code').fill(bg);
  await page.getByLabel('Colour code').press('Enter');
  await page.keyboard.press('Escape');
  const warning = panel.getByRole('alert').filter({ hasText: 'The text is hard to read' });
  await expect(warning).toBeVisible();
  await expect(page.locator('[data-hard-to-read]')).toBeVisible({ timeout: 20_000 });
  await warning.getByRole('button').click();
  await expect(warning).toHaveCount(0);
  await expect(page.locator('[data-hard-to-read]')).toHaveCount(0, { timeout: 20_000 });

  const name = `Mine ${Date.now()}`.slice(0, 30);
  await panel.getByLabel('Name of your palette').fill(name);
  await panel.getByRole('button', { name: 'Save as my palette' }).click();
  await expect(panel.getByRole('button', { name, exact: true })).toBeVisible();
  await saved(page);
  await openPost(page, await postOf(request, 'rail-timeline'));
  await openPanel(page, 'Colours');
  await panel.getByRole('button', { name, exact: true }).click();
  await panel.getByRole('button', { name, exact: true }).hover();
  await panel.getByRole('button', { name: `Remove palette ${name}` }).click();
  await expect(panel.getByRole('button', { name, exact: true })).toHaveCount(0);
});

test('fonts change as a pair or one by one', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = await openPost(page, id) as [string];
  await openPanel(page, 'Fonts');
  const panel = page.getByRole('region', { name: 'Fonts of the post' });
  const pair = panel.locator('.grid').first().getByRole('button').nth(2);
  const label = (await pair.getAttribute('aria-label'))!;
  await pair.click();
  await expect.poll(async () => (await look(page)).fonts?.heading?.family).toBe(label.split(' with ')[0]);
  await panel.getByRole('button', { name: 'Font of body text' }).click();
  await page.getByLabel('Find a font').fill('Outfit');
  await page.getByRole('button', { name: 'Outfit', exact: true }).click();
  await expect.poll(async () => (await look(page)).fonts?.body?.family).toBe('Outfit');
  expect((await look(page)).fonts?.heading?.family).toBe(label.split(' with ')[0]);
  await page.keyboard.press('Escape');
  await kept(page, id, p);
});

test('background: patterns, textures and a gradient that turns, each with its settings; layers move, hide and go', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = await openPost(page, id) as [string];
  await openPanel(page, 'Background');
  const panel = page.getByRole('region', { name: 'Background', exact: true });
  await panel.getByRole('button', { name: 'Grain', exact: true }).or(panel.locator('.grid-cols-5').getByRole('button').first()).first().click();
  await expect.poll(async () => !!(await layer(page, 'texture'))).toBe(true);
  await panel.getByRole('group', { name: 'Texture settings' }).getByRole('slider', { name: 'Strength' }).fill('0.3');
  await expect.poll(async () => (await layer(page, 'texture'))?.opacity).toBe(0.3);

  await panel.locator('.grid-cols-4').first().getByRole('button').nth(1).click();
  await expect.poll(async () => !!(await layer(page, 'pattern'))).toBe(true);
  await panel.getByRole('group', { name: 'Pattern settings' }).getByRole('slider', { name: 'Turned' }).fill('30');
  await expect.poll(async () => (await layer(page, 'pattern'))?.angle).toBe(30);

  await panel.getByRole('button', { name: 'Deeper below' }).click();
  const settings = panel.getByRole('group', { name: 'Gradient settings' });
  await settings.getByRole('button', { name: 'Direction right', exact: true }).click();
  await expect.poll(async () => (await layer(page, 'gradient'))?.angle).toBe(90);
  for (const v of ['120', '170', '215']) await settings.getByRole('slider', { name: 'Direction' }).fill(v);
  await expect.poll(async () => (await layer(page, 'gradient'))?.angle).toBe(215);
  const drawn = await page.evaluate(() => (document.querySelector('[data-slide] iframe') as HTMLIFrameElement).contentDocument!.documentElement.outerHTML);
  expect(drawn).toContain('215deg');
  // The way of the slider is one step.
  await undo(page);
  await expect.poll(async () => (await layer(page, 'gradient'))?.angle).toBe(90);

  const list = panel.getByRole('list', { name: 'Background layers' });
  const types = async () => (await layers(page)).map((l) => l.type);
  const order = await types();
  await list.getByRole('button', { name: /^Hide Gradient/ }).click();
  await expect.poll(async () => (await layer(page, 'gradient'))?.off).toBe(true);
  await list.getByRole('button', { name: /^Move Gradient up/ }).click();
  await expect.poll(types).not.toEqual(order);
  await list.getByRole('button', { name: /^Remove Gradient/ }).click();
  await expect.poll(async () => !!(await layer(page, 'gradient'))).toBe(false);
  expect(await notices(page)).toEqual([]);
  await kept(page, id, p);
});

const BOX: N[] = [{ id: 'nt1', tag: 'div', name: 'Box', style: { position: 'absolute', left: '100px', top: '200px', width: '400px', height: '300px', background: 'linear-gradient(135deg, $accent 0%, #112233 100%)' } }];
test('a gradient written into a box can be turned, recoloured and taken away', async ({ page, request }) => {
  const id = await postWith(request, 'rail-timeline', BOX);
  const [p] = await openPost(page, id) as [string];
  await page.evaluate(() => window.__editor.select('nt1'));
  const bar = page.getByRole('toolbar', { name: 'Selected part' });
  await bar.getByRole('button', { name: 'Gradient or pattern' }).click();
  const pop = page.locator('[data-slot="popover-content"]');
  await expect(pop.getByRole('button', { name: 'Direction down and right' })).toHaveAttribute('aria-pressed', 'true');
  await pop.getByRole('button', { name: 'Direction up', exact: true }).click();
  const background = () => page.evaluate(() => { const e = window.__editor.element(window.__editor.state().pageId, 'nt1')!; return e.ownerDocument.defaultView!.getComputedStyle(e).backgroundImage; });
  await expect.poll(background).toContain('0deg');
  await pop.getByRole('button', { name: 'Only the colour' }).click();
  await expect.poll(background).toBe('none');
  expect((await node(page, 'nt1')).style!.background).toBeUndefined();
  await undo(page);
  await expect.poll(background).toContain('0deg');
  await page.keyboard.press('Escape');
  await kept(page, id, p);
});

test('"Surprise me" changes the look in one step, without a word that cannot be read', async ({ page, request }) => {
  await openPost(page, await postOf(request, 'rail-timeline'));
  await openPanel(page, 'Colours');
  const before = JSON.stringify(await look(page).then(({ tokens, fonts, pages }) => [tokens, fonts, pages]));
  const now = async () => JSON.stringify(await look(page).then(({ tokens, fonts, pages }) => [tokens, fonts, pages]));
  await page.getByRole('button', { name: 'Surprise me' }).click();
  await expect.poll(now).not.toBe(before);
  await undo(page);
  await expect.poll(now).toBe(before);
  expect(await notices(page)).toEqual([]);
});
