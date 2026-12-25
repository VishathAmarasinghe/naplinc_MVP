import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { copyOf, differs, exported, openCarousel, openPanel, openSlide, saved } from './kit';

/** Phase 4 (docs/carousel-frontend-plan.md): warnings while editing, one change for all slides, text effects, and the export. */

const checked = (page: Page) => page.waitForFunction(() => window.__carousel.state().view.status === 'saved' && !window.__carousel.reading().asking, null, { timeout: 60_000 });
type Node = { id: string; tag?: string; role?: string; name?: string; runs?: { text: string }[]; style?: Record<string, string>; effect?: unknown; children?: Node[] };
const pagesOf = (page: Page) => page.evaluate(() => (window.__carousel.state().view.design as unknown as { pages: { id: string; root: unknown }[] }).pages) as Promise<{ id: string; root: Node }[]>;
const all = (n: Node): Node[] => [n, ...(n.children ?? []).flatMap(all)];
/** The title of every slide but the cover, when all of them are texts of their own. */
const titles = async (page: Page) => (await pagesOf(page)).slice(1).flatMap((p) => all(p.root).filter((n) => n.role === 'headline' && n.runs && n.tag !== 'text').slice(0, 1).map((n) => ({ ...n, pageId: p.id })));
const pick = async (page: Page, at: { pageId: string; id: string }) => { await openSlide(page, at.pageId); await page.evaluate((id) => window.__carousel.select(id), at.id); };
async function size(page: Page, px: number): Promise<void> {
  const field = page.getByLabel('Text size');
  await field.fill(String(px));
  await field.press('Enter');
}

test('a text that becomes too small is found, repaired with one click, and undo brings it back', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  const [title] = await titles(page);
  await checked(page);
  const before = await page.evaluate(() => window.__carousel.reading().problems.length);
  await pick(page, title!);
  await size(page, 12);
  await page.waitForFunction((id) => window.__carousel.reading().problems.some((p) => p.kind === 'small' && p.nodeId === id), title!.id);
  await page.evaluate(() => window.__carousel.select(null));
  await page.locator('[data-problems]').click();
  const row = page.locator('[data-problem="small"]').first();
  await expect(row).toContainText('12px is hard to read');
  await row.getByRole('button', { name: 'Fix', exact: true }).click();
  await checked(page);
  expect(await page.evaluate(() => window.__carousel.reading().problems.length)).toBe(before);
  expect((await titles(page))[0]!.style!['font-size']).toBe('22px');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.waitForFunction(() => window.__carousel.reading().problems.some((p) => p.kind === 'small'));
});

test('a warning can be left as it is, also after a reload, and can go into the chat', async ({ page, request }) => {
  const id = await copyOf(request, 'Real 2');
  await openCarousel(page, id);
  const [title] = await titles(page);
  await pick(page, title!);
  await size(page, 12);
  await page.waitForFunction((x) => window.__carousel.reading().problems.some((p) => p.kind === 'small' && p.nodeId === x), title!.id);
  await page.locator('[data-problems]').click();
  await page.locator('[data-problem="small"]').getByRole('button', { name: /^Fix in chat/ }).click();
  await expect(page.locator('textarea').filter({ hasText: 'on slide 2: 12px is hard to read' })).toBeVisible();
  await page.locator('[data-problems]').click();
  const n = Number(await page.locator('[data-problems]').getAttribute('data-problems'));
  await page.locator('[data-problem="small"]').getByRole('button', { name: 'Leave it as it is' }).click();
  await expect(page.locator('[data-problem="small"]')).toHaveCount(0);
  await expect(page.getByText('1 left as it is')).toBeVisible();
  await saved(page);
  await openCarousel(page, id);
  await page.waitForFunction(() => window.__carousel.reading().problems.length > 0);
  if (n > 1) await expect(page.locator('[data-problems]')).toHaveAttribute('data-problems', String(n - 1)); else await expect(page.locator('[data-problems]')).toHaveCount(0);
});

test('a new size of one title can be taken for all slide titles, as one step', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  const list = await titles(page);
  const was = list.map((t) => t.style!['font-size']);
  await pick(page, list[0]!);
  await size(page, 58);
  const ask = page.getByRole('group', { name: 'Where to change it' });
  await ask.getByRole('button', { name: 'All slide titles' }).click();
  await expect(ask).toBeHidden();
  expect((await titles(page)).map((t) => t.style!['font-size'])).toEqual(list.map(() => '58px'));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(async () => (await titles(page)).map((t) => t.style!['font-size'])).toEqual(['58px', ...was.slice(1)]);
  // "Only here" and another part end the question.
  await size(page, 60);
  await ask.getByRole('button', { name: 'Only here' }).click();
  await expect(ask).toBeHidden();
  await size(page, 62);
  await expect(ask).toBeVisible();
  await page.evaluate(() => window.__carousel.select(null));
  await expect(ask).toBeHidden();
});

test('corners and lines of all slides change together and look the same in the export', async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, 'Template winding-road-map');
  await openCarousel(page, id);
  await openPanel(page, 'Elements');
  const before = JSON.stringify(await pagesOf(page));
  const sliders = page.locator('section').filter({ hasText: 'Boxes and lines on all slides' }).getByRole('slider');
  expect(await sliders.count()).toBeGreaterThan(0);
  const first = sliders.first();
  await first.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  expect(JSON.stringify(await pagesOf(page))).not.toBe(before);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
});

test('shadow, outline and hollow look the same in the export', async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, 'Real 1');
  await openCarousel(page, id);
  const list = await titles(page);
  for (const [i, name] of ['Shadow', 'Outline', 'Hollow'].entries()) {
    await pick(page, list[i]!);
    await page.getByRole('button', { name: 'Text effect', exact: true }).click();
    await page.getByRole('radio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
  }
  expect((await titles(page)).slice(0, 3).map((t) => (t.effect as { kind: string }).kind)).toEqual(['shadow', 'outline', 'hollow']);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.002);
});

test('the text of the post is kept while it is typed, saved, and undo says that it went back', async ({ page, request }) => {
  const id = await copyOf(request, 'Real 3');
  await openCarousel(page, id);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const field = page.getByLabel('Text of the post', { exact: true });
  await field.fill('Half a thought');
  // The tab is closed in the middle of it.
  await openCarousel(page, id);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(field).toHaveValue('Half a thought');
  await field.fill('Where is your main tap?');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await (await request.get(`/api/projects/${id}/post`)).json() as { text: string }).text).toBe('Where is your main tap?');
  await saved(page);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByText('The text of the post was changed back')).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(field).not.toHaveValue('Where is your main tap?');
});

test('words nobody could check stop the export until the user answers for them; then PDF, ZIP and pictures come', async ({ page, request }) => {
  const id = await copyOf(request, 'Real 5');
  await openCarousel(page, id);
  await request.patch(`/api/projects/${id}`, { data: { name: 'What: a “plan”?' } });
  await openCarousel(page, id);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const stop = page.locator('[data-claims]');
  await expect(stop).toBeVisible({ timeout: 60_000 });
  const n = Number(await stop.getAttribute('data-claims'));
  await stop.getByRole('button', { name: 'It is right', exact: true }).first().click();
  await expect(stop).toHaveAttribute('data-claims', String(n - 1));
  await stop.getByRole('button', { name: /^All \d+ are right$/ }).click();
  await expect(page.getByText('All words are settled.')).toBeVisible();
  for (const [label, name, magic] of [['PDF', 'What a “plan”.pdf', '%PDF'], ['ZIP', 'What a “plan”.zip', 'PK']] as const) {
    await page.getByRole('radio', { name: new RegExp(`^${label}`) }).click();
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), page.getByRole('button', { name: `Download ${label}` }).click()]);
    expect(file.suggestedFilename()).toBe(name);
    expect((await readFile(await file.path())).subarray(0, magic.length).toString()).toBe(magic);
  }
  await page.getByRole('radio', { name: /^PNG/ }).click();
  await page.getByRole('button', { name: 'Make the pictures' }).click();
  await expect(page.getByRole('link', { name: /^Download slide/ })).toHaveCount((await pagesOf(page)).length, { timeout: 60_000 });
  // A change of the slides makes the files old.
  expect((await exported(request, id)).length).toBeGreaterThan(3);
});
