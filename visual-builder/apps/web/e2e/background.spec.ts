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

  // Picture with 55% darkening: about 0.8 × 0.45 = 0.36 bright, so light text.
  await bg.getByRole('button', { name: 'Picture' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  await expect(frame(page).locator('[data-vb-bg]')).toHaveCount(2);
  await expect.poll(() => headline(page)).toBe('#FFFFFF');
  expect(contrastRatio('#FFFFFF', grey(0.8 * 0.45))).toBeGreaterThanOrEqual(4.5);

  // Darken down to 10%: about 0.72 bright, so dark text.
  const darken = bg.getByRole('slider', { name: 'Darken' });
  await darken.focus();
  await page.keyboard.press('Home');
  await expect(page.getByText('version 3')).toBeVisible();
  // Two quick presses: each commits, one after the other.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('version 5')).toBeVisible();
  await expect.poll(() => headline(page)).toMatch(/^#(?!FFFFFF)[0-9A-F]{6}$/);
  const dark = await headline(page);
  expect(contrastRatio(dark, grey(0.8 * 0.9))).toBeGreaterThanOrEqual(4.5);

  // Plain and gradient with dots on the dark theme background: light text.
  await bg.getByRole('button', { name: 'Plain' }).click();
  await expect.poll(() => headline(page)).toBe('#FFFFFF');
  expect(contrastRatio('#FFFFFF', '#14122B')).toBeGreaterThanOrEqual(4.5);
  await bg.getByRole('button', { name: 'Gradient with dots' }).click();
  await expect(frame(page).locator('[data-vb-bg]')).toHaveCount(2);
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
