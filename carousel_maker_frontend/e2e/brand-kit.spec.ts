import { expect, test } from '@playwright/test';
import { same } from './by-chat';
import { copyOf, openCarousel, openPanel, saved } from './kit';

/** The real brand of the server, through the form. One after the other: there is only one. */
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20_000 });

type Kit = { revision: number; words: Record<'name' | 'handle' | 'company' | 'website', string>; photo?: { file: string }; logo?: object; colors?: Record<string, string>; fonts?: object };
const svg = (color: string) => ({ name: 'me.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${color}"/></svg>`) });

test.beforeEach(async ({ request }) => {
  // A brand with nothing in it.
  for (const which of ['photo', 'logo']) await request.delete(`/api/brand/kit/${which}`);
  const { revision } = await (await request.get('/api/brand/kit')).json() as Kit;
  expect((await request.put('/api/brand/kit', { data: { revision, words: { name: 'Naplinc', handle: '@naplinc', company: '', website: '' } } })).ok()).toBe(true);
});

test('entered once: name, photo, colours and fonts are kept, used on the open carousel, and taken away again', async ({ page, request }) => {
  const kit = async () => await (await request.get('/api/brand/kit')).json() as Kit;
  const id = await copyOf(request, 'Template lime-boxed-words');
  await openCarousel(page, id);
  await page.getByRole('button', { name: 'Brand', exact: true }).click();
  const idle = async () => { await page.waitForFunction(() => !!document.querySelector('[data-brand][aria-busy="false"]')); await saved(page); };
  const save = page.getByRole('button', { name: 'Save and use here' });
  await expect(save).toBeDisabled();

  await page.getByLabel('Website').fill('not a website');
  await expect(page.getByLabel('Website')).toHaveAttribute('aria-invalid', 'true');
  await expect(save).toBeDisabled();
  await page.getByLabel('Website').fill('https://acme.com');
  await page.getByRole('textbox', { name: 'Company' }).fill('Acme');
  await page.getByLabel('Your name').fill('Ann <b>Lee</b>');
  await save.click();
  await idle();
  expect((await kit()).words).toEqual({ name: 'Ann <b>Lee</b>', handle: '@naplinc', company: 'Acme', website: 'acme.com' });
  // Written as words, never as markup.
  expect(await page.evaluate(() => window.__carousel.state().view.design.pages.some((p) => (document.querySelector(`[data-slide="${p.id}"] iframe`) as HTMLIFrameElement).contentDocument!.body.textContent!.includes('Ann <b>Lee</b>')))).toBe(true);

  const pick = async (color: string, button: string) => { const chooser = page.waitForEvent('filechooser'); await page.getByRole('button', { name: button }).click(); await (await chooser).setFiles(svg(color)); await idle(); };
  await pick('#cc3344', 'Add your photo');
  await expect(page.getByRole('button', { name: 'Change your photo' })).toBeVisible();
  const photos = () => page.evaluate(() => { const d = window.__carousel.state().view.design as unknown as { pages: { root: object }[] }; return [...JSON.stringify(d.pages).matchAll(/"brand":"photo"[^}]*?"asset":"([^"]+)"/g)].map((m) => m[1]!); });
  const first = await photos();
  expect(first.length).toBeGreaterThan(0);
  expect(new Set(first).size).toBe(1);
  await pick('#2255aa', 'Change your photo');
  const second = await photos();
  expect(second).toHaveLength(first.length);
  expect(second[0]).not.toBe(first[0]);

  await page.getByRole('button', { name: 'Keep the ones of this carousel' }).click();
  await idle();
  expect((await kit()).colors).toMatchObject({ bg: expect.stringMatching(/^#/) as unknown as string, accent: expect.stringMatching(/^#/) as unknown as string });
  await expect(page.getByRole('button', { name: 'Use my colours and fonts' })).toBeVisible();
  const other = await copyOf(request, 'Real 3');
  await openCarousel(page, other);
  await page.getByRole('button', { name: 'Brand', exact: true }).click();
  await page.getByRole('button', { name: 'Use my colours and fonts' }).click();
  await saved(page);
  expect(await page.evaluate(() => (window.__carousel.state().view.design as unknown as { tokens: Record<string, string> }).tokens.accent?.toLowerCase())).toBe((await kit()).colors!.accent!.toLowerCase());

  await page.getByRole('button', { name: 'Remove your photo' }).click();
  await idle();
  expect((await kit()).photo).toBeUndefined();
});

test('a brand that was changed in another tab is not written over', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  await page.getByRole('button', { name: 'Brand', exact: true }).click();
  await page.getByLabel('Your name').fill('Too late');
  const now = await (await request.get('/api/brand/kit')).json() as Kit;
  await request.put('/api/brand/kit', { data: { revision: now.revision, words: { ...now.words, name: 'First' } } });
  await page.getByRole('button', { name: 'Save and use here' }).click();
  await expect(page.getByLabel('Your name')).toHaveValue('First');
  expect((await (await request.get('/api/brand/kit')).json() as Kit).words.name).toBe('First');
});

test('by chat as with the buttons: page numbers, whose carousel it is, the colours and fonts of the brand (plan 5.10 B)', async ({ page, request }) => {
  test.setTimeout(150_000);
  const { revision } = await (await request.get('/api/brand/kit')).json() as Kit;
  const colors = { bg: '#102030', ink: '#F5F5F5', accent: '#FFB000' };
  expect((await request.put('/api/brand/kit', { data: { revision, words: { name: 'Ann Lee', handle: '@annlee', company: 'Acme', website: '' }, colors } })).ok()).toBe(true);
  const ids = await openCarousel(page, await copyOf(request, 'Real 3'));
  await openPanel(page, 'Brand');
  const idle = async () => { await page.waitForFunction(() => !!document.querySelector('[data-brand][aria-busy="false"]')); await saved(page); };
  const middle = ids.slice(1, -1);
  const numbers = page.getByRole('button', { name: /^Page numbers?: middle$/ });
  const on = await numbers.getAttribute('aria-pressed') !== 'true';
  await same(page, async () => { await numbers.click(); await idle(); }, 'brand', { asked: 'Please do brand', steps: [{ do: 'sign', sign: 'page_number', on, pageIds: middle }] });
  await same(page, async () => { await page.getByRole('radiogroup', { name: 'Name line: middle' }).getByRole('radio', { name: 'Company' }).click(); await idle(); }, 'brand', { asked: 'Please do brand', steps: [{ do: 'name_line', show: 'company', pageIds: middle }] });
  await same(page, async () => { await page.getByRole('button', { name: 'Use my colours and fonts' }).click(); await saved(page); }, 'brand', { asked: 'Please do brand', steps: [{ do: 'look', pageIds: null }] });
});
