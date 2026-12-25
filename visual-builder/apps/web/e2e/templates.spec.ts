import { expect, test } from '@playwright/test';
import { clickPart, frame, seedProject, open } from './helpers.ts';

test('the start page shows the templates; one of them becomes an editable post', async ({ page }) => {
  await page.goto('/');
  const gallery = page.getByRole('list', { name: 'Templates' });
  await expect(gallery.getByRole('listitem')).toHaveCount(10);
  await expect(page.getByText('72 templates')).toBeVisible();
  await page.getByRole('button', { name: 'Show more templates' }).click();
  await expect(gallery.getByRole('listitem')).toHaveCount(30);
  await page.getByRole('combobox', { name: 'Amount of text' }).click();
  await page.getByRole('option', { name: 'Few words' }).click();
  await expect(gallery.getByRole('listitem')).toHaveCount(14);
  await page.getByRole('button', { name: 'Show all' }).click();

  // The e2e server has no index: only the words themselves are compared.
  await page.getByLabel('Search templates').fill('iceberg');
  await page.getByLabel('Search templates').press('Enter');
  await expect(page.getByText('Best matches for “iceberg”')).toBeVisible();
  await gallery.locator('[data-template="iceberg-below"]').click();
  const dialog = page.getByRole('dialog');
  const name = `Iceberg ${Date.now()}`;
  await dialog.getByLabel('Name of the new post').fill(name);
  await dialog.getByRole('button', { name: 'Start with this' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Post' })).toContainText(name);
  await expect(frame(page).getByText('What a good post costs')).toBeVisible();

  await clickPart(page, 'h1', { double: true });
  await expect(page.getByTestId('editing')).not.toBeEmpty();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('What a good book costs');
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(frame(page).getByText('What a good book costs')).toBeVisible();
});

test('the panel stands beside a post, closes with a click on its icon and opens with another, and starting leaves the first post alone', async ({ page, request }) => {
  const name = `Panel ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  const button = page.getByRole('navigation', { name: 'Design tools' }).getByRole('button', { name: 'Templates' });
  const panel = page.getByRole('region', { name: 'Templates' });
  await expect(panel.getByRole('listitem')).toHaveCount(72);
  await button.click();
  await expect(panel).toBeHidden();
  await button.click();
  await panel.locator('[data-template="rail-timeline"]').click();
  await page.getByRole('button', { name: 'Start with this' }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('canvas-panel')).not.toContainText(name);
  await page.getByRole('combobox', { name: 'Post' }).click();
  await page.getByRole('option', { name }).click();
  await expect(page.getByTestId('canvas-panel')).toContainText('version 1');
  await expect(frame(page).getByText('all your doors')).toBeVisible();
});
