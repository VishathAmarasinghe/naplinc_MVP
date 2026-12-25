import { expect, test } from '@playwright/test';
import { frame, seedProject } from './helpers.ts';

const NOTES = [
  'One tap feeds the kitchen, the bath and the garden.',
  'We closed it for a day and saved 40 litres.',
  'Most people never look at their main tap until something breaks, and then they cannot find it in a hurry. This post is for them, and it should feel calm and practical rather than alarming.',
].join('\n\n');

test('an idea on the start page makes a post, opens it, and the two agents start; leaving and coming back keeps their work', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'What do you want to post today?' })).toBeVisible();
  await expect(page.getByTestId('chat-panel')).toHaveCount(0);
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await expect(start).toBeDisabled();
  await page.getByLabel('Your idea').fill('x'.repeat(4001));
  await expect(page.getByRole('alert')).toContainText('1 characters too many');
  await expect(start).toBeDisabled();
  await page.getByLabel('Your idea').fill(NOTES);
  await page.getByLabel('Your idea').press('Enter');

  const chat = page.getByTestId('chat-panel');
  await expect(chat.getByText('We closed it for a day and saved 40 litres.').first()).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Post' })).toContainText('One tap feeds the kitchen');
  await expect(page).toHaveURL(/#\/p\/one-tap-feeds/);
  const words = page.getByRole('region', { name: 'Words review' });
  await expect(words).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByTestId('start-page')).toBeVisible();
  const recent = page.getByRole('list', { name: 'Recent works' });
  await expect(recent.getByRole('listitem').first()).toContainText('One tap feeds the kitchen');
  await expect(recent.getByRole('listitem').first()).toContainText('Nothing on it yet');
  await recent.getByRole('button').first().click(); // the picture, not the menu
  await expect(words).toBeVisible();
  await expect(chat.getByText('We closed it for a day and saved 40 litres.').first()).toBeVisible();
});

test('recent works show a picture, open the post, and Back and reload do what people expect', async ({ page, request }) => {
  const name = `Recent ${Date.now()}`;
  await seedProject(request, name);
  await page.goto('/');
  const work = page.getByRole('list', { name: 'Recent works' }).getByRole('button', { name }).first();
  await expect.poll(() => work.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(480);
  await work.click();
  await expect(page.getByTestId('canvas-panel')).toContainText(name);
  await page.reload();
  await expect(page.getByTestId('canvas-panel')).toContainText(name);
  await page.goBack();
  await expect(page.getByTestId('start-page')).toBeVisible();
  await page.goForward();
  await expect(page.getByTestId('canvas-panel')).toContainText(name);
  await expect(frame(page).locator('[data-vb-id="n2"]')).toBeVisible();
});

test('leaving a post while the agents work frees the start page for another one', async ({ page, request }) => {
  test.setTimeout(90_000);
  const other = `Other ${Date.now()}`;
  await seedProject(request, other);
  await page.goto('/');
  await page.getByLabel('Your idea').fill(NOTES);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('chat-panel')).toBeVisible();
  await page.goBack();
  await page.getByRole('list', { name: 'Recent works' }).getByRole('button', { name: other }).first().click();
  const chat = page.getByTestId('chat-panel');
  await expect(page.getByTestId('canvas-panel')).toContainText(other);
  await expect(chat.getByText('We closed it for a day')).toHaveCount(0);
  await chat.getByLabel('Message').fill('hello');
  await expect(chat.getByRole('button', { name: 'Send' })).toBeEnabled();
});

test('an address of a post that is not there leads to the start page', async ({ page }) => {
  await page.goto('/#/p/not-there-abc123');
  await expect(page.getByTestId('start-page')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('a recent work is renamed, duplicated with its pictures, moved to the bin and put back', async ({ page, request }) => {
  const name = `Menu ${Date.now()}`;
  const meta = await seedProject(request, name);
  await page.goto('/');
  const recent = page.getByRole('list', { name: 'Recent works' });
  const more = async (of: string, what: string) => { await recent.getByRole('button', { name: `More for ${of}`, exact: true }).click(); await page.getByRole('menuitem', { name: what }).click(); };

  await more(name, 'Rename');
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue(name);
  const next = `${name} new`;
  await page.getByRole('textbox', { name: 'Name' }).fill(next);
  await page.getByRole('textbox', { name: 'Name' }).press('Enter');
  await expect(recent.getByRole('button', { name: `More for ${next}`, exact: true })).toBeVisible();
  // Its history and version stay: only the name is another one.
  expect(((await (await request.get(`/api/projects/${meta.id}`)).json()) as { meta: unknown }).meta).toMatchObject({ name: next, head: 1 });

  await more(next, 'Duplicate');
  const copy = `${next} (copy)`;
  await expect(recent.getByRole('listitem').first()).toContainText(copy);
  const list = (await (await request.get('/api/projects')).json()) as { id: string; name: string }[];
  const copied = await (await request.get(`/api/projects/${list.find((p) => p.name === copy)!.id}`)).json();
  expect(Object.keys(copied.assets)).toEqual(['a1']);
  expect((await request.get(`/files/projects/${copied.meta.id}/assets/${copied.assets.a1.preview}`)).status()).toBe(200);

  await more(copy, 'Move to bin');
  await expect(recent.getByRole('button', { name: `More for ${copy}`, exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bin', exact: true }).click();
  await page.getByRole('list', { name: 'Bin' }).getByRole('button', { name: `Put ${copy} back` }).click();
  await expect(page.getByRole('button', { name: `Put ${copy} back` })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to recent works' }).click();
  await expect(recent.getByRole('button', { name: `More for ${copy}`, exact: true })).toBeVisible();
});
