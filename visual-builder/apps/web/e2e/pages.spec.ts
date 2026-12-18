import { expect, test } from '@playwright/test';
import { frame, open, seedProject } from './helpers.ts';

test('add, duplicate, reorder and delete pages; 9th add disabled', async ({ page, request }) => {
  const name = `Pages ${Date.now()}`;
  const meta = await seedProject(request, name); // p1, p11
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const strip = page.getByRole('navigation', { name: 'Pages' });
  const pageIds = async () => (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages.map((p: { id: string }) => p.id);

  // Add after the current page: an empty page with the same background, shown at once.
  await page.getByRole('button', { name: 'Add page' }).click();
  await expect(strip.getByRole('button', { name: /^Page \d$/ })).toHaveCount(3);
  await expect(strip.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  await expect(frame(page).locator('[data-vb-bg]')).toHaveCount(2);
  await expect(frame(page).locator('[data-vb-page] [data-vb-id] [data-vb-id]')).toHaveCount(0);
  const added = (await pageIds())[1];

  // Duplicate page 1.
  await strip.getByRole('button', { name: 'Page 1' }).click();
  await page.getByRole('button', { name: 'Duplicate page' }).click();
  await expect(strip.getByRole('button', { name: /^Page \d$/ })).toHaveCount(4);
  await expect(strip.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const afterDup = await pageIds();
  expect(afterDup[0]).toBe('p1');
  expect(afterDup[2]).toBe(added);

  // Drag page 4 onto page 1: it becomes first.
  await strip.getByRole('button', { name: 'Page 4' }).dragTo(strip.getByRole('button', { name: 'Page 1' }));
  await expect.poll(pageIds).toEqual(['p11', afterDup[0], afterDup[1], afterDup[2]]);

  // Delete asks first.
  await strip.getByRole('button', { name: 'Page 1' }).click();
  await page.getByRole('button', { name: 'Delete page' }).click();
  await expect(page.getByText('Delete page?')).toBeVisible();
  await page.getByRole('button', { name: 'No' }).click();
  await expect(strip.getByRole('button', { name: /^Page \d$/ })).toHaveCount(4);
  await page.getByRole('button', { name: 'Delete page' }).click();
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(strip.getByRole('button', { name: /^Page \d$/ })).toHaveCount(3);
  expect(await pageIds()).not.toContain('p11');
  await expect(strip.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');

  // Up to 8 pages; the 9th add is disabled.
  const add = page.getByRole('button', { name: 'Add page' });
  for (let n = 4; n <= 8; n++) {
    await add.click();
    await expect(strip.getByRole('button', { name: /^Page \d$/ })).toHaveCount(n);
  }
  await expect(add).toBeDisabled();
  await expect(page.getByText('At most 8 pages')).toBeVisible();
});

test('the page strip can be hidden to give the canvas more room', async ({ page, request }) => {
  const name = `Strip toggle ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const before = (await page.getByTestId('canvas-box').boundingBox())!.height;
  await page.getByRole('button', { name: 'Hide pages' }).click();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
  await expect.poll(async () => (await page.getByTestId('canvas-box').boundingBox())!.height).toBeGreaterThan(before + 50);
  await page.getByRole('button', { name: 'Show pages' }).click();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeVisible();
});
