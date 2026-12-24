import { expect, test, type Page } from '@playwright/test';
import { boxes, copyOf, differs, drag, openCarousel, openSlide, projects, saved } from './kit';

/** Design tools, step A: the look of a whole carousel by hand, decorations over the edge and on several slides. */

test.use({ actionTimeout: 15_000 });

type Part = { id: string; name?: string; link?: string; over?: boolean; angle?: number; style?: Record<string, string>; children?: Part[] };
type D = { theme: string; tokens: Record<string, string>; fonts?: Record<string, { family: string }>; pages: { id: string; tokens?: Record<string, string>; background: { type: string; pattern?: string; opacity?: number }[]; root: Part }[] };
const design = (page: Page): Promise<D> => page.evaluate(() => window.__carousel.state().view.design as unknown as D);
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true }).click();
const section = async (page: Page, name: string) => { const b = page.getByRole('button', { name, exact: true }); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };
const read = (page: Page) => page.waitForFunction(() => !window.__carousel.reading().asking && window.__carousel.state().view.status === 'saved', null, { timeout: 60_000 });
const ground = (page: Page, pageId: string) => page.evaluate((id) => getComputedStyle((document.querySelector(`[data-slide="${id}"] iframe`) as HTMLIFrameElement).contentDocument!.querySelector('[data-vb-page]')!).getPropertyValue('--bg').trim(), pageId);
const look = ({ theme, tokens, fonts, pages }: D) => ({ theme, tokens, fonts, pages });

for (const { name } of projects()) {
  test(`${name}: a new look is the same in the export, says what is hard to read, and one undo each takes it back`, async ({ page, request, browser, baseURL }) => {
    const id = await copyOf(request, name);
    const [first] = await openCarousel(page, id);
    await openSlide(page, first!);
    const before = look(await design(page));

    // Pointing shows it, going away takes it back, nothing is changed.
    const was = await ground(page, first!);
    const dark = page.getByRole('button', { name: 'Neon 1', exact: true });
    await dark.hover();
    await expect.poll(() => ground(page, first!)).not.toBe(was);
    expect(look(await design(page))).toEqual(before);
    await page.mouse.move(700, 20);
    await expect.poll(() => ground(page, first!)).toBe(was);

    await dark.click();
    await page.mouse.move(700, 20);
    const painted = await design(page);
    expect(painted.theme).toBe('neon-1');
    await section(page, 'Fonts');
    await page.getByRole('button', { name: 'Playfair Display with Chivo' }).click();
    await section(page, 'Background');
    await page.getByRole('button', { name: 'Grid', exact: true }).click();
    await page.getByRole('button', { name: 'Glow in the corner' }).click();
    await page.mouse.move(700, 20);
    const all = await design(page);
    expect(all.fonts!.heading!.family).toBe('Playfair Display');
    for (const p of all.pages) expect(p.background.map((l) => l.type)).toEqual(expect.arrayContaining(['gradient', 'pattern']));
    await read(page);

    // The warning can be answered with one click.
    const hard = await page.evaluate(() => window.__carousel.reading().texts);
    if (hard.some((t) => t.use)) {
      await page.getByRole('button', { name: /^Make .* readable$/ }).click();
      await read(page);
      const left = await page.evaluate(() => window.__carousel.reading().texts);
      expect(left.filter((t) => hard.some((h) => h.nodeId === t.nodeId && h.use))).toEqual([]);
      await undo(page);
    }
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.0005);

    await undo(page); await undo(page); await undo(page);
    expect(look(await design(page))).toEqual(look(painted));
    await undo(page);
    expect(look(await design(page))).toEqual(before);
    await saved(page);
    const stored = await (await request.get(`/api/projects/${id}`)).json() as { design: D };
    expect(look(stored.design)).toEqual(before);
  });
}

test('only this slide, every second slide, own colours and a layer by hand', async ({ page, request }) => {
  const id = await copyOf(request, 'Real 1');
  const ids = await openCarousel(page, id);
  await openSlide(page, ids[1]!);
  await page.getByRole('radio', { name: 'Only this slide' }).click();
  await page.getByRole('button', { name: 'Vibrant 1', exact: true }).click();
  let d = await design(page);
  expect(d.pages.map((p) => !!p.tokens)).toEqual(ids.map((_, i) => i === 1));
  await page.getByRole('radio', { name: 'All slides' }).click();
  await page.getByRole('radio', { name: 'On accent' }).click();
  d = await design(page);
  expect(d.pages.map((p) => !!p.tokens)).toEqual(ids.map((_, i) => i % 2 === 1));

  // A text colour that cannot be read is said at once, with the nearest one that can.
  await page.getByRole('radio', { name: 'All alike' }).click();
  await page.getByRole('button', { name: 'Carousel colour: text' }).click();
  await page.getByRole('textbox', { name: 'Colour code' }).fill(d.tokens.bg!);
  await page.getByRole('textbox', { name: 'Colour code' }).press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByText('The text is hard to read on the background.')).toBeVisible();
  await page.getByText('The text is hard to read on the background.').getByRole('button').click();
  await expect(page.getByText('The text is hard to read on the background.')).toBeHidden();

  await section(page, 'Background');
  await page.getByRole('button', { name: 'Waves', exact: true }).click();
  await page.locator('[data-ground-layer="pattern"]').getByRole('button', { name: 'Waves', exact: true }).click();
  const strength = page.locator('[data-ground-layer="pattern"]').getByRole('slider', { name: 'Strength' });
  const patterns = async () => (await design(page)).pages.map((p) => p.background.find((l) => l.type === 'pattern')?.opacity);
  const start = await patterns();
  await strength.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  expect(new Set(await patterns())).toEqual(new Set([0.2]));
  await undo(page);
  expect(await patterns()).toEqual(start);

  await page.getByRole('button', { name: 'Surprise me' }).click();
  expect((await design(page)).theme).not.toBe(d.theme);
  await saved(page);
});

test('a decoration on all slides, over the edge, changed everywhere or only here; the export is the canvas', async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, 'Real 2');
  const ids = await openCarousel(page, id);
  await openSlide(page, ids[1]!);
  const before = look(await design(page));
  await section(page, 'Decorations');
  await page.getByRole('button', { name: 'Ring', exact: true }).click();
  const rings = async () => (await design(page)).pages.map((p) => p.root.children!.filter((c) => c.name === 'Ring'));
  let r = await rings();
  expect(r.every((x) => x.length === 1)).toBe(true);
  expect(new Set(r.flat().map((x) => x.link)).size).toBe(1);

  await page.getByRole('tab', { name: 'part' }).click();
  await page.getByRole('button', { name: 'Place: bottom left' }).click();
  r = await rings();
  expect(new Set(r.flat().map((x) => `${x.style!.left} ${x.style!.top}`)).size).toBe(1);
  expect(r[0]![0]!.style!.left).toMatch(/^-/);
  await page.getByRole('radio', { name: 'Only here' }).click();
  await page.getByRole('textbox', { name: 'Angle' }).fill('30');
  await page.getByRole('textbox', { name: 'Angle' }).press('Enter');
  r = await rings();
  expect(r.map((x) => !!x[0]!.link)).toEqual(ids.map((_, i) => i !== 1));
  expect(r.filter((x) => x[0]!.angle === 30)).toHaveLength(1);
  await undo(page); await undo(page); await undo(page);
  expect(look(await design(page))).toEqual(before);

  // One on this slide, half on the next.
  await page.getByRole('tab', { name: 'design' }).click();
  await page.getByRole('radio', { name: 'Only this slide' }).click();
  await page.getByRole('button', { name: 'Burst', exact: true }).click();
  await page.getByRole('tab', { name: 'part' }).click();
  await page.getByRole('button', { name: 'Half on the next slide' }).click();
  const burst = (await design(page)).pages[1]!.root.children!.find((c) => c.name === 'Burst')!;
  expect(burst.over).toBe(true);
  await page.waitForTimeout(300);
  const [here, there] = [(await boxes(page, ids[1]!))[burst.id]!, (await boxes(page, ids[2]!))[burst.id]!];
  expect(there[0]).toBeCloseTo(here[0] - 1080, 0);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.0005);

  // Moved by its other half, both halves move.
  const at = await openSlide(page, ids[2]!);
  await page.evaluate((x) => window.__carousel.select(x), burst.id);
  const y = there[1] + there[3] / 2;
  await drag(page, { x: at.x + 30 * at.scale, y: at.y + y * at.scale }, { x: 0, y: -100 * at.scale });
  await page.waitForTimeout(300);
  const [here2, there2] = [(await boxes(page, ids[1]!))[burst.id]!, (await boxes(page, ids[2]!))[burst.id]!];
  expect(there2[1]).toBeLessThan(there[1] - 60);
  expect(here2[1]).toBeCloseTo(there2[1], 0);
  await saved(page);
});

test('a gradient in a shape, a mirror, an emoji and an SVG drawing', async ({ page, request, browser, baseURL }) => {
  const id = await copyOf(request, 'Real 3');
  const ids = await openCarousel(page, id);
  await openSlide(page, ids[0]!);
  await page.getByRole('radio', { name: 'Only this slide' }).click();
  await section(page, 'Decorations');
  await page.getByRole('button', { name: 'Half circle', exact: true }).click();
  await page.getByRole('button', { name: 'Gradient or pattern' }).click();
  await page.getByRole('button', { name: 'Soft slope' }).last().click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Mirror', exact: true }).click();
  const shape = (await design(page)).pages[0]!.root.children!.find((c) => c.name === 'Half circle')!.children![0] as Part & { filling?: { type: string }; attrs: Record<string, string> };
  expect(shape.filling?.type).toBe('gradient');
  expect(shape.attrs.transform).toContain('scale(-1 1)');
  await page.getByRole('tab', { name: 'add' }).click();
  await page.getByRole('button', { name: 'Add 🚀' }).click();
  await page.getByRole('tab', { name: 'add' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload a picture or SVG drawing' }).click();
  await (await chooser).setFiles({ name: 'mark.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><path d="M0 0H40V20Z" fill="#E4572E"/></svg>') });
  await expect.poll(async () => JSON.stringify((await design(page)).pages[0]!.root).includes('"type":"image"')).toBe(true);
  expect(await differs(page, request, browser, baseURL!, id)).toBeLessThan(0.0005);
});
