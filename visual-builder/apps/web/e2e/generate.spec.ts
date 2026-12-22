import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { FileStore } from '@vb/store';
import brand from '../../../workspace/brand.json' with { type: 'json' };
import { frame, open, WORKSPACE } from './helpers.ts';

const MESSAGE = 'Make a post: a 2026 survey of office workers found 62% reuse the same password at work, and 45% never change it.';

async function toPicker(page: Page, request: APIRequestContext, name: string) {
  const res = await request.post('/api/projects', { data: { name, format: 'single' } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  await open(page, name);
  const format = page.getByRole('radiogroup', { name: 'Format' });
  await expect(format.getByRole('radio', { name: 'Single' })).toHaveAttribute('aria-checked', 'true');
  // The two agents are the default for a single post (team.spec.ts); this file follows the classic steps.
  await page.getByRole('radiogroup', { name: 'Engine' }).getByRole('radio', { name: 'Classic' }).click();
  await page.getByLabel('Message').fill(MESSAGE);
  await page.getByRole('button', { name: 'Send' }).click();

  const review = page.getByRole('region', { name: 'Brief review' });
  await expect(review).toBeVisible({ timeout: 20_000 });
  await expect(review.getByLabel('Core message')).toHaveValue('One leaked password unlocks every account you reuse it on.');
  await expect(review.getByText('58/140')).toBeVisible();
  await expect(review.getByText('“62% reuse the same password at work”')).toBeVisible();
  await expect(review.getByText('Your idea').first()).toBeVisible();
  await review.getByRole('button', { name: 'Remove fact f2' }).click();
  await expect(review.getByRole('button', { name: 'Keep fact f2' })).toBeVisible();
  await review.getByRole('button', { name: 'Continue' }).click();
  await expect(review).toBeHidden();

  const picker = page.getByRole('region', { name: 'Concepts' });
  await expect(picker.getByRole('img')).toHaveCount(3, { timeout: 30_000 });
  return { id, picker };
}

test('generate with fake model: brief review, remove a fact, continue, 3 thumbnails appear, preview one, use it -> canvas shows it as version 2', async ({ page, request }) => {
  const { id, picker } = await toPicker(page, request, `Generate ${Date.now()}`);
  const facts = JSON.parse((await new FileStore(WORKSPACE).readProjectFile(id, 'source/facts.json'))!.toString('utf8')) as { facts: { id: string; approved: boolean }[] };
  expect(facts.facts.map((f) => [f.id, f.approved])).toEqual([['f1', true], ['f2', false]]);
  await expect(picker.getByText('Sixty two percent reuse logins at work')).toBeVisible();

  await picker.getByRole('button', { name: 'Preview concept 2' }).click();
  const banner = page.getByRole('status', { name: 'Concept preview' });
  await expect(banner).toContainText('Previewing concept 2');
  await expect(frame(page).getByText('for every door')).toBeVisible();
  await banner.getByRole('button', { name: 'Back' }).click();
  await expect(banner).toBeHidden();

  await picker.getByRole('button', { name: 'Preview concept 2' }).click();
  await page.getByRole('button', { name: 'Use this' }).click();
  await expect(page.getByTestId('canvas-panel').getByText('version 2')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('status', { name: 'Concept preview' })).toBeHidden();
  await expect(picker).toBeHidden();
  await expect(frame(page).getByText('for every door')).toBeVisible();
  // the footer's brand name, from the workspace brand kit (the e2e workspace copies it)
  await expect(frame(page).getByText(brand.name)).toBeVisible();
});

test('reload while waiting for pick restores the picker', async ({ page, request }) => {
  const name = `Reload ${Date.now()}`;
  await toPicker(page, request, name);
  await page.reload();
  await open(page, name);
  const picker = page.getByRole('region', { name: 'Concepts' });
  await expect(picker.getByRole('img')).toHaveCount(3);
  await expect(picker.getByRole('button', { name: 'Three more' })).toBeEnabled();
});

test('cancel run at the picker clears the cards, and a reload does not bring them back (review)', async ({ page, request }) => {
  const name = `Cancel ${Date.now()}`;
  const { picker } = await toPicker(page, request, name);
  await page.getByRole('button', { name: 'Cancel run' }).click();
  await expect(picker).toBeHidden();
  await page.reload();
  await open(page, name);
  await expect(page.getByLabel('Message')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Concepts' })).toBeHidden();
});
