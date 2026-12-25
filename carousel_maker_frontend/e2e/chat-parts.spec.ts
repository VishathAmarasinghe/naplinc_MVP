import { expect, test, type Page } from '@playwright/test';
import { now, same } from './by-chat';
import { copyOf, openCarousel, openPanel, openPosition, openSlide, saved } from './kit';

/** Plan 5.10 B, the rest of chat-tools.spec.ts: every other way to add or change a part, and own colours and fonts, by hand and by chat. */

test.use({ actionTimeout: 15_000 });
test.setTimeout(240_000);

const PART = { value: null, pageIds: null, place: null, overEdge: false, x: null, y: null, width: null, height: null, angle: null, color: null, strength: null, layer: null };
/** The wish names what the hand did before, so it may change that too. */
const ASKED = { asked: 'Please do arrange' };
const RESTYLE = { pageId: null, palette: null, everySecond: null, theme: null, colors: null, fonts: null, sizes: null, line: null, corner: null };

/** The second slide of a carousel, and its texts. */
async function start(page: Page, id: string): Promise<{ ids: string[]; here: string; texts: string[] }> {
  const ids = await openCarousel(page, id);
  const here = ids[1]!;
  await openSlide(page, here);
  return { ids, here, texts: await page.evaluate((p) => { const c = window.__carousel; return c.ids(p).filter((x) => /^(H1|H2|P)$/.test(c.element(p, x)?.tagName ?? '')); }, here) };
}
const select = (page: Page, list: string[]) => page.evaluate((x) => window.__carousel.choose(x), list);
const position = async (page: Page, list: string[]) => { await select(page, list); await openPosition(page); };
const type = async (page: Page, field: string, value: number) => { const f = page.getByLabel(field, { exact: true }); await f.fill(String(value)); await f.press('Enter'); };
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click();
/** A part from the Elements panel on this slide only: its id. */
async function add(page: Page, name: string, x?: number): Promise<string> {
  await openPanel(page, 'Elements');
  await page.getByRole('radio', { name: 'Only this slide' }).click();
  await press(page, name);
  if (x !== undefined) { await openPosition(page); await type(page, 'X', x); }
  await saved(page);
  return page.evaluate(() => window.__carousel.state().selection!);
}
const picture = async (page: Page, color: string) => ({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(await page.evaluate((c) => { const k = document.createElement('canvas'); k.width = 300; k.height = 200; const x = k.getContext('2d')!; x.fillStyle = c; x.fillRect(0, 0, 300, 200); return k.toDataURL('image/png').split(',')[1]!; }, color), 'base64') });
async function choose(page: Page, button: string, color: string): Promise<void> {
  const file = await picture(page, color);
  const chooser = page.waitForEvent('filechooser');
  await press(page, button);
  await (await chooser).setFiles(file);
}
const assetOf = (page: Page, id: string) => page.evaluate((x) => { const find = (n: { id: string; asset?: string; children?: never[] }): string | undefined => (n.id === x ? n.asset : (n.children ?? []).map(find).find(Boolean)); return (window.__carousel.state().view.design.pages as unknown as { root: never }[]).map((p) => find(p.root)).find(Boolean); }, id);

test('new parts: a shape, an arrow, a title, an emoji', async ({ page, request }) => {
  const { here } = await start(page, await copyOf(request, 'Template beige-line-art'));
  const one = { ...PART, pageIds: [here] };
  await same(page, async () => { await add(page, 'Circle'); await openPosition(page); await type(page, 'Width', 200); await type(page, 'Height', 200); }, 'add_part', { ...one, kind: 'circle', width: 200, height: 200 });
  await same(page, async () => { await add(page, 'Arrow'); await openPosition(page); await type(page, 'Angle', 20); }, 'add_part', { ...one, kind: 'arrow', angle: 20 });
  await same(page, async () => { await openPanel(page, 'Elements'); await press(page, 'Add a title'); await page.keyboard.type('Bread first'); await page.keyboard.press('Escape'); }, 'add_part', { ...one, kind: 'title', value: 'Bread first' });
  await same(page, () => add(page, 'Add 🔥').then(() => undefined), 'add_part', { ...one, kind: 'emoji', value: '🔥' });
});

test('new parts: an icon and a picture, and another picture in its place', async ({ page, request }) => {
  const { here } = await start(page, await copyOf(request, 'Template beige-line-art'));
  const one = { ...PART, pageIds: [here] };
  await openPanel(page, 'Elements');
  const count = async (what: string) => JSON.stringify(await now(page)).split(what).length - 1;
  const icons = await count('"type":"icon"');
  await page.getByLabel('Search icons').fill('rocket');
  const icon = page.getByRole('button', { name: /^Icon .*rocket/ }).first();
  await same(page, async () => { await icon.click(); await expect.poll(() => count('"type":"icon"')).toBe(icons + 1); }, 'add_part', { ...one, kind: 'icon', value: 'rocket' });
  await openPanel(page, 'Pictures');
  const before = await count('"asset":');
  let id = '';
  const upload = async () => { await choose(page, 'Upload a picture or SVG drawing', '#3388cc'); await expect.poll(() => count('"asset":')).toBe(before + 1); id = await page.evaluate(() => window.__carousel.state().selection!); };
  await same(page, upload, 'add_part', async () => ({ ...one, kind: 'picture', value: await assetOf(page, id) }));
  await upload();
  await saved(page);
  const first = await assetOf(page, id);
  await same(page, async () => { await select(page, [id]); await choose(page, 'Replace picture', '#cc5533'); await expect.poll(() => assetOf(page, id)).not.toBe(first); },
    'arrange', async () => ({ ...ASKED, steps: [{ do: 'picture', ids: [id], asset: await assetOf(page, id) }] }));
});

test('how a part looks: filled, painted, see-through, mirrored, hidden, the style of another', async ({ page, request }) => {
  const [a, b] = (await start(page, await copyOf(request, 'Template beige-line-art'))).texts as [string, string];
  const arrow = await add(page, 'Arrow');
  const box = await add(page, 'Box');
  const pop = async (id: string, name: string) => { await select(page, [id]); await press(page, name); };
  const dialog = page.locator('[data-slot="popover-content"]');
  await same(page, async () => { await pop(box, 'Gradient or pattern'); await dialog.getByRole('button', { name: 'Grid', exact: true }).click(); await page.keyboard.press('Escape'); }, 'arrange', { ...ASKED, steps: [{ do: 'fill', ids: [box], gradient: null, pattern: 'grid', color: null, strength: null }] });
  await same(page, async () => { await pop(box, 'Gradient or pattern'); await dialog.getByRole('button', { name: 'Glow in the corner', exact: true }).click(); await page.keyboard.press('Escape'); }, 'arrange', { ...ASKED, steps: [{ do: 'fill', ids: [box], gradient: 'glow-corner', pattern: null, color: null, strength: null }] });
  await same(page, async () => { await pop(box, 'Fill'); await dialog.getByLabel('Colour code').fill('#3366CC'); await dialog.getByLabel('Colour code').press('Enter'); await page.keyboard.press('Escape'); }, 'arrange', { ...ASKED, steps: [{ do: 'paint', ids: [box], color: '#3366CC' }] });
  await same(page, async () => { await pop(box, 'Transparency'); await dialog.getByLabel('Transparency').fill('40'); await page.keyboard.press('Escape'); }, 'arrange', { ...ASKED, steps: [{ do: 'strength', ids: [box], strength: 0.6 }] });
  await same(page, async () => { await pop(arrow, 'Mirror'); }, 'arrange', { ...ASKED, steps: [{ do: 'mirror', ids: [arrow] }] });
  await same(page, async () => { await openPanel(page, 'Layers'); await page.locator(`[data-layer="${box}"]`).getByRole('button', { name: /^Hide / }).click(); }, 'arrange', { ...ASKED, steps: [{ do: 'hide', ids: [box] }] });
  await same(page, async () => { await pop(a, 'Copy style'); await select(page, [b]); await page.keyboard.press('ControlOrMeta+Alt+KeyV'); }, 'arrange', { ...ASKED, steps: [{ do: 'copy_style', ids: [b], from: a }] });
});

test('where parts stand: spread, larger together, behind the words', async ({ page, request }) => {
  const { here } = await start(page, await copyOf(request, 'Template beige-line-art'));
  const [box, circle, line] = [await add(page, 'Box', 40), await add(page, 'Circle', 200), await add(page, 'Arrow', 590)];
  await same(page, async () => { await position(page, [box, circle, line]); await press(page, 'Spread side by side'); }, 'arrange', { ...ASKED, steps: [{ do: 'spread', ids: [box, circle, line], way: 'side_by_side' }] });
  await same(page, async () => {
    await position(page, [box, circle]);
    const all = await page.evaluate(([p, x, y]) => { const b = window.__carousel.boxes(p!); const [m, n] = [b[x!]!, b[y!]!]; const [l, t] = [Math.min(m[0], n[0]), Math.min(m[1], n[1])]; return [l, t, Math.max(m[0] + m[2], n[0] + n[2]) - l, Math.max(m[1] + m[3], n[1] + n[3]) - t]; }, [here, box, circle]) as [number, number, number, number];
    // By hand the corner opposite stays; the chat keeps the middle.
    await type(page, 'Width', all[2] * 1.2);
    await type(page, 'X', all[0] - all[2] * 0.1);
    await type(page, 'Y', all[1] - all[3] * 0.1);
  }, 'arrange', { ...ASKED, steps: [{ do: 'scale', ids: [box, circle], by: 1.2 }] });
  await openPanel(page, 'Layers');
  const lowest = await page.evaluate((p) => { const c = window.__carousel; return [...document.querySelectorAll('[data-layer]')].reverse().map((e) => (e as HTMLElement).dataset.layer!).find((id) => c.element(p, id)?.textContent?.trim())!; }, here);
  await same(page, async () => { await openPanel(page, 'Layers'); await page.locator(`[data-layer="${box}"]`).dragTo(page.locator(`[data-layer="${lowest}"]`)); }, 'arrange', { ...ASKED, steps: [{ do: 'layer', ids: [box], step: 'behind_words' }] });
});

test('where parts stand: on which slides, a pair, over the edge or not', async ({ page, request }) => {
  const { ids } = await start(page, await copyOf(request, 'Real 2'));
  const ring = await add(page, 'Ring');
  await same(page, async () => { await position(page, [ring]); await press(page, 'Choose'); await press(page, 'Slide 3'); }, 'arrange', { ...ASKED, steps: [{ do: 'slides', ids: [ring], pageIds: [ids[1], ids[2]] }] });
  await same(page, async () => { await position(page, [ring]); await press(page, 'A second one opposite'); }, 'arrange', { ...ASKED, steps: [{ do: 'pair', ids: [ring] }] });
  await same(page, async () => { await position(page, [ring]); await page.getByRole('switch', { name: 'Goes on over the edge' }).click(); }, 'arrange', { ...ASKED, steps: [{ do: 'over_edge', ids: [ring], on: true }] });
});

test('own colours, and a pair of fonts', async ({ page, request }) => {
  await start(page, await copyOf(request, 'Real 1'));
  await openPanel(page, 'Colours');
  const colour = async (role: string, code: string) => {
    await press(page, `Carousel colour: ${role}`);
    const field = page.locator('[data-slot="popover-content"]').getByLabel('Colour code');
    await field.fill(code); await field.press('Enter'); await page.keyboard.press('Escape'); await expect(field).toHaveCount(0);
  };
  const none = { bg: null, ink: null, accent: null, accent2: null };
  await same(page, () => colour('accent', '#CC3355'), 'restyle', { ...RESTYLE, colors: { ...none, accent: '#CC3355' } });
  await same(page, async () => { await colour('background', '#102030'); await colour('text', '#F5F5F5'); }, 'restyle', { ...RESTYLE, colors: { ...none, bg: '#102030', ink: '#F5F5F5' } });
  await openPanel(page, 'Fonts');
  const pair = page.locator('button[aria-label*=" with "][aria-pressed="false"]').first();
  const [heading, body] = (await pair.getAttribute('aria-label'))!.split(' with ') as [string, string];
  let fonts: Record<string, unknown> = {};
  await same(page, async () => {
    await page.getByRole('button', { name: `${heading} with ${body}`, exact: true }).click();
    await saved(page);
    fonts = await page.evaluate(() => { const { heading: h, secondary, body: b, accent } = (window.__carousel.state().view.design as unknown as { fonts: Record<string, unknown> }).fonts; return { heading: h, secondary, body: b, accent }; });
  }, 'restyle', () => ({ ...RESTYLE, fonts }));
});
