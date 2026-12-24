import { expect, test, type Page } from '@playwright/test';
import { copyOf, differs, openCarousel, projects, saved, templates } from './kit';

/**
 * Design tools, step B: the user's brand on every slide of all test carousels and templates.
 * The kit of these tests is answered here and not by the server, so that they can run at the same time; `brand-kit.spec.ts` uses the real one.
 */

test.use({ actionTimeout: 20_000 });

const WORDS = { name: 'Alexandra Montgomery', handle: '@alexmontgomery', company: 'Northwind Studio', website: 'northwind.studio' };
const PHOTO = { file: 'photo-0123456789abcdef.png', mime: 'image/png', width: 64, height: 64, brightness: 0.5 };
/** What the made carousels are signed with. */
const OLD = /test person|@test\b|naplinc/i;

type Words = typeof WORDS;
async function kitOf(page: Page): Promise<{ words: Words; puts: unknown[] }> {
  const kit = { words: { ...WORDS }, puts: [] as unknown[] };
  let revision = 3;
  const body = () => ({ revision, words: kit.words, photo: PHOTO, former: [{ name: 'Naplinc', handle: '@naplinc', company: '', website: '' }] });
  await page.route('**/api/brand/kit', async (route) => {
    if (route.request().method() === 'PUT') { const input = route.request().postDataJSON() as { words: Words }; kit.puts.push(input); kit.words = input.words; revision += 1; }
    await route.fulfill({ json: body() });
  });
  await page.route('**/files/brand/*', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>' }));
  // The photo of the brand as a picture of this carousel: a real upload, with where it is from.
  await page.route('**/api/projects/*/brand/photo', async (route) => {
    const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#3388cc'; x.fillRect(0, 0, 64, 64); return c.toDataURL('image/png').split(',')[1]!; });
    const id = /projects\/([^/]+)\//.exec(route.request().url())![1]!;
    const res = await page.request.post(`/api/projects/${id}/assets`, { multipart: { file: { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') } } });
    expect(res.ok(), await res.text()).toBe(true);
    await route.fulfill({ json: { ...await res.json() as object, from: PHOTO.file } });
  });
  return kit;
}
const idle = async (page: Page) => { await page.waitForFunction(() => !!document.querySelector('[data-brand][aria-busy="false"]'), null, { timeout: 60_000 }); await saved(page); };
const design = (page: Page) => page.evaluate(() => JSON.stringify((({ pages, tokens, theme, fonts }) => ({ pages, tokens, theme, fonts }))(window.__carousel.state().view.design as unknown as Record<string, unknown>)));

type Seen = { text: string; own: { text: string; inside: boolean; readable: boolean; covered: string[] }[]; photos: number };
/** What each slide shows: its visible words, the lines with the user's name on them, and whether other words lie on those. */
const seen = (page: Page, find: string[]): Promise<Seen[]> => page.evaluate((words) => window.__carousel.state().view.design.pages.map((p) => {
  const doc = (document.querySelector(`[data-slide="${p.id}"] iframe`) as HTMLIFrameElement).contentDocument!;
  const slide = doc.querySelector('[data-vb-page]')!.getBoundingClientRect();
  const walker = doc.createTreeWalker(doc.querySelector('[data-vb-page]')!, NodeFilter.SHOW_TEXT);
  const texts: { text: string; rects: DOMRect[]; el: Element }[] = [];
  const rgb = (color: string) => (/^rgba?\(([\d., ]+)\)$/.exec(color)?.[1] ?? '').split(',').map(Number);
  const light = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  /** Against the nearest box with a colour under the words: a card, or else the slide itself. */
  const reads = (el: Element, at: DOMRect) => {
    const under = [...doc.querySelector('[data-vb-page]')!.querySelectorAll('div, p, span, section')].filter((e) => { const [b, cs] = [e.getBoundingClientRect(), doc.defaultView!.getComputedStyle(e)]; const c = rgb(cs.backgroundColor); return cs.visibility !== 'hidden' && (c.length === 3 || c[3]! > 0.9) && b.left <= at.left && b.right >= at.right && b.top <= at.top && b.bottom >= at.bottom; }).pop();
    if (!under) return true;
    const [a, b] = [light(rgb(doc.defaultView!.getComputedStyle(el).color)), light(rgb(doc.defaultView!.getComputedStyle(under).backgroundColor))];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3;
  };
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent!.trim() || doc.defaultView!.getComputedStyle(n.parentElement!).visibility === 'hidden') continue;
    const r = doc.createRange(); r.selectNodeContents(n);
    texts.push({ text: n.textContent!.trim(), rects: [...r.getClientRects()], el: n.parentElement! });
  }
  // Two lines of text may share a little room above and below their letters.
  const meet = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) * 0.35;
  return {
    text: texts.map((t) => t.text).join(' | '),
    own: texts.filter((t) => words.some((w) => t.text.toLowerCase().includes(w.toLowerCase()))).map((t) => ({
      text: t.text,
      inside: t.rects.every((r) => r.left >= slide.left && r.right <= slide.right && r.top >= slide.top && r.bottom <= slide.bottom),
      readable: reads(t.el, t.rects[0]!),
      covered: texts.filter((o) => o !== t && o.rects.some((a) => t.rects.some((b) => meet(a, b)))).map((o) => o.text),
    })),
    photos: [...doc.querySelectorAll('[data-vb-id]')].filter((e) => e.getAttribute('data-vb-type') === 'image' || !!e.querySelector(':scope > img') || e.tagName === 'IMG').length,
  };
}), find);
const right = (slides: Seen[], where: number[]) => {
  for (const [i, s] of slides.entries()) {
    expect(s.text, `slide ${i + 1}`).not.toMatch(OLD);
    if (where.includes(i)) expect(s.own.length, `slide ${i + 1}: ${s.text}`).toBeGreaterThan(0);
    for (const o of s.own) expect({ slide: i + 1, ...o }).toEqual({ slide: i + 1, text: o.text, inside: true, readable: true, covered: [] });
  }
};

const all = [...projects(), ...templates().filter((t) => !projects().some((p) => p.name === t.name))];
for (const { name } of all) {
  test(`${name}: name and photo are right on every slide, a change of name too, and one undo each takes it back`, async ({ page, request, browser, baseURL }) => {
    const kit = await kitOf(page);
    const id = await copyOf(request, name);
    await openCarousel(page, id);
    const drawn = (await seen(page, ['test person', '@test', 'naplinc'])).flatMap((s, i) => (s.own.length ? [i] : []));
    // Real 4 was drawn without any name line: there the user says where to show it.
    const signed = drawn.length ? drawn : (await seen(page, [])).map((_, i) => i);
    expect(drawn.length > 0).toBe(name !== 'Real 4');
    const [before, plain] = [await design(page), await seen(page, [])];

    await page.getByRole('button', { name: 'Brand', exact: true }).click();
    const zones = ['first', 'middle', 'last'];
    if (drawn.length) { await page.getByRole('button', { name: 'Put my brand on it' }).click(); await idle(page); }
    else for (const z of zones) { await page.getByRole('radiogroup', { name: `Name line: ${z}` }).getByRole('radio', { name: 'You' }).click(); await idle(page); }
    const branded = await seen(page, [WORDS.name, WORDS.handle]);
    right(branded, signed);
    for (const i of signed) expect(branded[i]!.photos, `photo on slide ${i + 1}`).toBe(plain[i]!.photos + 1);
    await expect(page.locator('[data-brand-behind]')).toHaveCount(0);
    const [first] = [await design(page)];

    // Another name, longer or shorter, follows on all slides in one step.
    await page.getByLabel('Your name').fill('Bo Li');
    await page.getByLabel('Your handle').fill('@boli');
    await page.getByRole('button', { name: 'Save and use here' }).click();
    await expect.poll(() => kit.puts.length).toBe(1);
    await idle(page);
    const renamed = await seen(page, ['Bo Li', '@boli']);
    right(renamed, signed);
    for (const s of renamed) expect(s.text).not.toMatch(/montgomery/i);
    expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.0005);

    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    expect(await design(page)).toBe(first);
    for (let i = drawn.length ? 1 : zones.length; i > 0; i--) await page.getByRole('button', { name: 'Undo', exact: true }).click();
    expect(await design(page)).toBe(before);
  });
}

for (const name of ['Real 1', 'Real 3', 'Real 5', 'Template dark-tape-labels', 'Template purple-ribbon-round', 'Template lime-boxed-words', 'Template pink-retro-windows']) {
  test(`${name}: who is shown on the first, middle and last slides, and the signs with their form`, async ({ page, request, browser, baseURL }) => {
    await kitOf(page);
    const id = await copyOf(request, name);
    const ids = await openCarousel(page, id);
    await page.getByRole('button', { name: 'Brand', exact: true }).click();
    const row = (zone: string, value: string) => page.getByRole('radiogroup', { name: `Name line: ${zone}` }).getByRole('radio', { name: value });
    for (const [zone, value] of [['first', 'You'], ['middle', 'None'], ['last', 'Both']] as const) {
      if (await row(zone, value).getAttribute('aria-checked') !== 'true') await row(zone, value).click();
      await idle(page);
      await expect(row(zone, value)).toHaveAttribute('aria-checked', 'true');
    }
    const lines = await seen(page, Object.values(WORDS));
    const last = ids.length - 1;
    expect(lines[0]!.own.length).toBeGreaterThan(0);
    for (let i = 1; i < last; i++) expect(lines[i]!.own, `slide ${i + 1}`).toEqual([]);
    expect(lines[last]!.text).toContain(WORDS.company);
    expect(lines[last]!.text).toMatch(/montgomery/i);
    right(lines, [0, last]);

    // A line where there was none can be read there too, whatever the cards on the slide look like.
    await row('middle', 'Company').click();
    await idle(page);
    right(await seen(page, Object.values(WORDS)), ids.map((_, i) => i));

    // The engagement icons are off until the user wants them.
    const sign = (what: string, zone: string) => page.getByRole('button', { name: `${what}: ${zone}` });
    for (const zone of ['first', 'middle', 'last']) await expect(sign('Engagement icons', zone)).toHaveAttribute('aria-pressed', 'false');
    for (const [what, zone] of [['Engagement icons', 'last'], ['Page number', 'middle'], ['Swipe sign', 'first']] as const) {
      if (await sign(what, zone).getAttribute('aria-pressed') !== 'true') await sign(what, zone).click();
      await idle(page);
      await expect(sign(what, zone)).toHaveAttribute('aria-pressed', 'true');
    }
    const before = await design(page);
    await page.getByRole('radiogroup', { name: 'Form of the signs' }).getByRole('radio', { name: 'Round' }).click();
    await idle(page);
    const numbers = await seen(page, []);
    for (let i = 1; i < last; i++) expect(numbers[i]!.text).toMatch(new RegExp(`(^|\\D)0?${i + 1}(\\D|$)`));
    expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.0005);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    expect(await design(page)).toBe(before);

    await sign('Engagement icons', 'last').click();
    await idle(page);
    await expect(sign('Engagement icons', 'last')).toHaveAttribute('aria-pressed', 'false');
  });
}
