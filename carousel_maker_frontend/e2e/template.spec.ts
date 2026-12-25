import { expect, test, type Page } from '@playwright/test';
import { copyOf, differs, openCarousel, projects, saved, templates } from './kit';

/** Design tools, step C: the gallery, the look of a template, its slides with the user's words, and a new carousel from one. */

test.use({ actionTimeout: 20_000 });

const pages = (page: Page) => page.evaluate(() => JSON.stringify((({ pages, tokens, theme, fonts }) => ({ pages, tokens, theme, fonts }))(window.__carousel.state().view.design as unknown as Record<string, unknown>)));
const undo = (page: Page) => page.keyboard.press('ControlOrMeta+z');
/** What the open slides say, from the drawn documents. */
const words = (page: Page): Promise<string[]> => page.evaluate(() => window.__carousel.state().view.design.pages.map((p) => ((document.querySelector(`[data-slide="${p.id}"] iframe`) as HTMLIFrameElement).contentDocument!.querySelector('[data-vb-page]') as HTMLElement).innerText.replace(/\s+/g, ' ').toLowerCase()));
const reviewed = (page: Page) => page.locator('[data-review][aria-busy="false"]').waitFor({ timeout: 90_000 });

test('pointing shows the look, a click takes it as one undo step, and the export is the canvas', async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, projects()[0]!.name);
  await openCarousel(page, id);
  const before = await pages(page);
  const said = await words(page);
  const look = page.getByRole('button', { name: 'Look of Beige Line Art', exact: true });
  const ground = () => page.evaluate(() => { const { pageId } = window.__carousel.state(); const doc = (document.querySelector(`[data-slide="${pageId}"] iframe`) as HTMLIFrameElement).contentDocument!; return doc.documentElement.outerHTML.includes('DM Serif'); });
  await look.hover();
  await expect.poll(ground).toBe(true);
  expect(await pages(page)).toBe(before);
  await page.mouse.move(700, 5);
  await expect.poll(ground).toBe(false);

  await look.click();
  await expect(look).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
  await saved(page);
  expect(await words(page)).toEqual(said);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
  await page.locator('body').click({ position: { x: 700, y: 5 } });
  await undo(page);
  await expect.poll(() => pages(page)).toBe(before);
});

test('only this slide', async ({ page, request }) => {
  const id = await copyOf(request, projects()[4]!.name);
  const [, second] = await openCarousel(page, id);
  await page.evaluate((p) => window.__carousel.goTo(p), second!);
  await page.getByRole('radio', { name: 'Only this slide' }).click();
  // Fixed codes that are colours of the palette are connected to it everywhere, so what counts is what the other slides show.
  const others = () => page.evaluate((p) => JSON.stringify(window.__carousel.state().view.design.pages.filter((x) => x.id !== p).map((x) => {
    const doc = (document.querySelector(`[data-slide="${x.id}"] iframe`) as HTMLIFrameElement).contentDocument!;
    return [...doc.querySelectorAll('[data-vb-page], [data-vb-page] *')].map((e) => { const c = doc.defaultView!.getComputedStyle(e); return [c.color, c.backgroundColor, c.fill, c.stroke, c.fontFamily, c.fontSize, e.getBoundingClientRect().toJSON()]; });
  })), second!);
  const [before, all] = [await others(), await pages(page)];
  await page.getByRole('button', { name: 'Look of Dark Neon Glow', exact: true }).or(page.getByRole('button', { name: 'Look of Black Mono Terminal', exact: true })).first().click();
  await expect.poll(() => pages(page), { timeout: 60_000 }).not.toBe(all);
  // A code that is almost a colour of the palette becomes that colour: a step or two of 255, which nobody sees.
  const parts = (text: string) => ({ words: text.replace(/\d+/g, '#'), numbers: (text.match(/\d+/g) ?? []).map(Number) });
  const [was, now] = [parts(before), parts(await others())];
  expect(now.words).toBe(was.words);
  expect(Math.max(...now.numbers.map((n, i) => Math.abs(n - was.numbers[i]!)))).toBeLessThanOrEqual(3);
});

test('the slides of a template: seen first, a layout and a text chosen, taken as one step', async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, projects()[4]!.name);
  const ids = await openCarousel(page, id);
  const before = await pages(page);
  await page.getByRole('button', { name: 'Take the slides of a template too' }).click();
  await page.getByRole('combobox', { name: 'Colour' }).selectOption({ index: 1 });
  expect(await page.locator('[data-template]').count()).toBeLessThan(18);
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.locator('[data-template]')).toHaveCount(18);
  await page.locator('[data-template="beige-line-art"]').click();
  await page.getByRole('button', { name: 'See it with my words' }).click();
  await reviewed(page);
  expect(await pages(page)).toBe(before);
  const slide = page.locator(`[data-review-slide="${ids[1]}"]`);
  await slide.getByRole('combobox').selectOption('own');
  await expect(slide).toHaveAttribute('data-layout', 'own', { timeout: 60_000 });
  await slide.getByRole('combobox').selectOption('middle-list');
  await expect(slide).toHaveAttribute('data-layout', 'middle-list', { timeout: 60_000 });
  await reviewed(page);
  const text = page.locator('[data-review-slide] [data-text-state]').first();
  await text.getByRole('button', { name: 'Leave it out' }).click();
  await reviewed(page);
  await expect(page.locator('[data-text-state="out"]')).toHaveCount(1, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Put it on the slide' }).click();
  await expect(page.locator('[data-text-state="out"]')).toHaveCount(0, { timeout: 60_000 });
  await reviewed(page);
  await page.getByRole('button', { name: 'Use these slides' }).click();
  await expect(page.locator('[data-review]')).toHaveCount(0);
  await saved(page);
  expect(await page.evaluate(() => window.__carousel.state().view.design.pages.map((p) => p.id))).toEqual(ids);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
  await undo(page);
  await expect.poll(() => pages(page)).toBe(before);
});

test('a new carousel from sample words and from pasted text', async ({ page }) => {
  // The page of a new carousel has an address of its own; the finished one gets another.
  let start = '';
  const begin = async () => { await page.goto('/'); await page.getByRole('button', { name: 'New carousel' }).click(); await page.waitForURL(/\/c\//); start = page.url(); };
  await begin();
  await page.locator('[data-template="lilac-soft-arcs"]').click();
  await page.getByLabel('Your text').fill('Plan the week\n\nStart on Sunday. Write down three things that must be done.\n\nKeep one hour free\n- For calls\n- For rest\n\nTry it for a month');
  await page.getByRole('button', { name: 'See the slides' }).click();
  await reviewed(page);
  await expect(page.locator('[data-review-slide]')).toHaveCount(4);
  await page.getByRole('button', { name: 'Make this carousel' }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/c/') && u.href !== start, { timeout: 60_000 });
  await openCarousel(page, new URL(page.url()).pathname.split('/').pop()!);
  const said = (await words(page)).join(' ');
  for (const w of ['plan the week', 'start on sunday', 'write down three things that must be done.', 'for calls', 'for rest', 'try it for a month']) expect(said).toContain(w);

  await begin();
  await page.locator('[data-template="black-mono-terminal"]').click();
  await page.getByRole('button', { name: 'Start with it' }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/c/') && u.href !== start, { timeout: 60_000 });
  expect((await openCarousel(page, new URL(page.url()).pathname.split('/').pop()!)).length).toBeGreaterThan(3);
});

for (const [i, { name }] of templates().entries()) test(`${name.slice(9)}: the canvas shows its slides as the export draws them`, async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, projects()[i % 5]!.name);
  await openCarousel(page, id);
  await page.getByRole('button', { name: 'Take the slides of a template too' }).click();
  await page.locator(`[data-template="${name.slice(9)}"]`).click();
  await page.getByRole('button', { name: 'See it with my words' }).click();
  await reviewed(page);
  const [took, all] = [await page.locator('[data-review-slide]:not([data-layout="own"])').count(), await page.locator('[data-review-slide]').count()];
  expect(took / all).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Use these slides' }).click();
  await expect(page.locator('[data-review]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__carousel.state().notices)).toEqual([]);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
});
