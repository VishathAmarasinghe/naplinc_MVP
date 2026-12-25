import { expect, test } from '@playwright/test';
import { contrastRatio, mix } from '@vb/schema';
import { openPanel } from './kit.ts';
import { frame, open, seedProject } from './helpers.ts';

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

test('S13: changing accent recolours every linked part including accent-dark', async ({ page, request }) => {
  const name = `Theme ${Date.now()}`;
  const meta = await seedProject(request, name);
  // a part coloured with the dark variant
  const res = await request.post(`/api/projects/${meta.id}/ops`, {
    data: { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n10', path: 'style.color', value: '$accent-dark' }] },
  });
  expect(res.status()).toBe(200);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  await openPanel(page, 'Colours');
  const theme = page.getByRole('region', { name: 'Colours of the post' });
  await theme.getByRole('button', { name: 'Post colour: Accent', exact: true }).click();
  await page.getByLabel('Colour code').fill('#00aa88');
  await page.getByLabel('Colour code').press('Enter');
  await expect(page.getByText('version 3')).toBeVisible();
  await expect(frame(page).locator('[data-mark="accent"]').first()).toHaveCSS('color', rgb('#00AA88'));
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCSS('color', rgb(mix('#00AA88', '#000000', 0.25)));
  const saved = (await (await request.get(`/api/projects/${meta.id}`)).json()).design;
  expect(saved.tokens.accent).toBe('#00AA88');
  expect(saved.lockedTokens).toEqual(['accent']);
  // The words on the accent can still be read, and nothing else moved.
  expect(contrastRatio(saved.tokens['on-accent'], '#00AA88')).toBeGreaterThanOrEqual(4.5);
  expect(saved.tokens.bg).toBe('#14122B');
  expect(saved.tokens['ink-muted']).toBe('#C9C5E8');
  await expect(theme.getByTestId('token-locked-accent')).toBeVisible();
});

test('switching to light theme changes --bg on the page wrapper', async ({ page, request }) => {
  const name = `Light ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await openPanel(page, 'Colours');
  const bg = () => frame(page).locator('[data-vb-page]').evaluate((el) => getComputedStyle(el).getPropertyValue('--bg').trim().toUpperCase());
  expect(await bg()).toBe('#14122B');
  const panel = page.getByRole('region', { name: 'Colours of the post' });
  await panel.getByRole('button', { name: 'Brand', exact: true }).click();
  await panel.getByRole('button', { name: 'Light', exact: true }).last().click();
  await expect(page.getByText('version 2')).toBeVisible();
  await expect.poll(bg).toBe('#F4F2EC');
});
