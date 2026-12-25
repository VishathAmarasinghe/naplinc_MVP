import { expect, test, type Page } from '@playwright/test';
import { contrastRatio } from '@vb/schema';
import { openPanel } from './kit.ts';
import { frame, open, seedProject } from './helpers.ts';

const hex = (rgb: string) => '#' + rgb.match(/\d+/g)!.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();
const grey = (b: number) => { const v = Math.round(b * 255).toString(16).padStart(2, '0').toUpperCase(); return `#${v}${v}${v}`; };
/** The headline's colour; '' while a redraw swaps frames (the old frame detaches). */
const headline = async (page: Page) => {
  try {
    return hex(await frame(page).locator('[data-vb-id="n2"]').evaluate((e) => getComputedStyle(e).color, undefined, { timeout: 2000 }));
  } catch {
    return '';
  }
};

test('S17: text tone switches with darkening and contrast estimate passes at each setting', async ({ page, request }) => {
  const name = `Background ${Date.now()}`;
  await seedProject(request, name); // photo a1 has brightness 0.8
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await openPanel(page, 'Background');
  const bg = page.getByRole('region', { name: 'Background' });

  // The picture with the page's own colour over it: dark, so light text.
  await bg.getByRole('button', { name: 'Picture 1 behind the post' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  await expect(frame(page).locator('[data-vb-bg]')).toHaveCount(4); // the two of the post, the picture and the colour over it
  await expect.poll(() => headline(page)).toBe('#FFFFFF');

  // Hardly any colour over it: the bright picture shows, so dark text.
  const over = bg.getByRole('group', { name: 'Colour over the picture' });
  await over.getByRole('slider', { name: 'Strength' }).fill('0.1');
  await expect.poll(() => headline(page)).toMatch(/^#(?!FFFFFF)[0-9A-F]{6}$/);
  const dark = await headline(page);
  expect(contrastRatio(dark, grey(0.8 * 0.9))).toBeGreaterThanOrEqual(4.5);

  // Only the colour, then a gradient with a pattern on the dark background: light text.
  await bg.getByRole('button', { name: 'Only the colour' }).click();
  await expect(frame(page).locator('[data-vb-bg]')).toHaveCount(1);
  await expect.poll(() => headline(page)).toBe('#FFFFFF');
  expect(contrastRatio('#FFFFFF', '#14122B')).toBeGreaterThanOrEqual(4.5);
  await bg.getByRole('button', { name: 'Deeper below' }).click();
  await bg.locator('.grid').first().getByRole('button').first().click();
  await expect(frame(page).locator('[data-vb-bg]')).toHaveCount(3);
  await expect.poll(() => headline(page)).toBe('#FFFFFF');
});

test('text tone can be forced', async ({ page, request }) => {
  const name = `Tone ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await openPanel(page, 'Background');
  await page.getByRole('combobox', { name: 'Text tone' }).click();
  await page.getByRole('option', { name: 'Dark text' }).click();
  await expect.poll(() => headline(page)).toMatch(/^#(?!FFFFFF)[0-9A-F]{6}$/);
});
