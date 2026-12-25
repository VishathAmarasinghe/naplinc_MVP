import { expect, test } from '@playwright/test';
import { ask, chat, differences, now, plain, same, undoAll } from './by-chat';
import { copyOf, openCarousel, openPanel, openPosition, openSlide, saved } from './kit';

/**
 * Plan 5.10 B, "done when": the same wish by hand and by chat gives the same slides, and one undo brings them back. Each test does
 * it by hand, takes it back, asks the scripted chat agent (fake-chat.ts) for it, compares, and takes that back in the chat. More ways to add and change parts: chat-parts.spec.ts. The brand: brand-kit.spec.ts.
 */

test.use({ actionTimeout: 15_000 });
// Every comparison is two changes, two undos and an answer of the agent with its review.
test.setTimeout(200_000);

const RESTYLE = { pageId: null, palette: null, everySecond: null, theme: null, colors: null, fonts: null, sizes: null, line: null, corner: null };
const GROUND = { pageIds: null, color: null, gradient: null, pattern: null, texture: null, picture: null, onTop: null };
const PATTERN = { name: 'grid', color: null, strength: null, size: null, angle: null, fade: null };
const PART = { kind: 'decoration', value: null, pageIds: null, place: null, overEdge: false, x: null, y: null, width: null, height: null, angle: null, color: null, strength: null, layer: null };

test('colours: a ready palette, on one slide, and every second slide on the accent colour', async ({ page, request }) => {
  const ids = await openCarousel(page, await copyOf(request, 'Real 1'));
  await openSlide(page, ids[1]!);
  await openPanel(page, 'Colours');
  await same(page, () => page.getByRole('button', { name: 'Neon 1', exact: true }).click(), 'restyle', { ...RESTYLE, palette: 'neon-1' });
  await same(page, () => page.getByRole('radio', { name: 'On accent' }).click(), 'restyle', { ...RESTYLE, everySecond: 'accent' });
  await page.getByRole('radio', { name: 'Only this slide' }).click();
  await same(page, () => page.getByRole('button', { name: 'Vibrant 1', exact: true }).click(), 'restyle', { ...RESTYLE, palette: 'vibrant-1', pageId: ids[1] });
});

test('background: a grid, a glow, paper, and a picture', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 2'));
  await openPanel(page, 'Background');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await same(page, () => click('Grid'), 'background', { ...GROUND, pattern: PATTERN });
  await same(page, () => click('Glow in the corner'), 'background', { ...GROUND, gradient: { name: 'glow-corner', from: null, to: null, angle: null, shape: null, strength: null } });
  await same(page, () => click('Paper'), 'background', { ...GROUND, texture: { name: 'paper', color: null, strength: null, size: null } });
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 90; const x = c.getContext('2d')!; x.fillStyle = '#3388cc'; x.fillRect(0, 0, 120, 90); return c.toDataURL('image/png').split(',')[1]!; }), 'base64');
  await same(page, async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Picture behind the slide' }).click();
    await (await chooser).setFiles({ name: 'sea.png', mimeType: 'image/png', buffer: png });
    await expect.poll(async () => JSON.stringify(await now(page)).includes('"type":"image","asset"')).toBe(true);
  }, 'background', async () => {
    const asset = await page.evaluate(() => (window.__carousel.state().view.design.pages[0] as unknown as { background: { type: string; asset?: string }[] }).background.find((l) => l.type === 'image')!.asset!);
    return { ...GROUND, picture: { asset, cover: null, coverStrength: null, focusX: null, focusY: null } };
  });
});

test('decorations: one on all slides in a corner and turned, and one that runs into the next slide', async ({ page, request }) => {
  const ids = await openCarousel(page, await copyOf(request, 'Real 2'));
  await openSlide(page, ids[1]!);
  await same(page, async () => {
    await openPanel(page, 'Elements');
    await page.getByRole('button', { name: 'Ring', exact: true }).click();
    await openPosition(page);
    await page.getByLabel('Angle').fill('30');
    await page.getByLabel('Angle').press('Enter');
    await page.getByRole('button', { name: 'Place: bottom left' }).click();
  }, 'add_part', { ...PART, value: 'ring', angle: 30, place: 'bottom-left' });
  await same(page, async () => {
    await openPanel(page, 'Elements');
    await page.getByRole('radio', { name: 'Only this slide' }).click();
    await page.getByRole('button', { name: 'Burst', exact: true }).click();
    await openPosition(page);
    await page.getByRole('button', { name: 'Half on the next slide' }).click();
  }, 'add_part', { ...PART, value: 'burst', pageIds: [ids[1]], place: 'middle', overEdge: true });
});

test('parts: placed, turned, lined up', async ({ page, request }) => {
  const ids = await openCarousel(page, await copyOf(request, 'Template beige-line-art'));
  await openSlide(page, ids[1]!);
  const title = await page.evaluate(() => { const c = window.__carousel; const { pageId } = c.state(); return c.ids(pageId).filter((id) => /^(H1|H2|P)$/.test(c.element(pageId, id)?.tagName ?? '')); });
  const [a, b] = title as [string, string];
  const select = (list: string[]) => page.evaluate((x) => window.__carousel.choose(x), list);
  const position = async (list: string[]) => { await select(list); await openPosition(page); };
  await same(page, async () => {
    await position([a]);
    await page.getByLabel('X', { exact: true }).fill('300'); await page.getByLabel('X', { exact: true }).press('Enter');
    await page.getByLabel('Angle').fill('12'); await page.getByLabel('Angle').press('Enter');
  }, 'arrange', { steps: [{ do: 'place', ids: [a], x: 300, y: null }, { do: 'turn', ids: [a], angle: 12, more: false }] });
  await same(page, async () => { await position([a]); await page.getByRole('button', { name: 'Right edge' }).click(); await page.getByRole('button', { name: 'Bottom edge' }).click(); },
    'arrange', { steps: [{ do: 'align', ids: [a], edge: 'right', to: 'slide' }, { do: 'align', ids: [a], edge: 'bottom', to: 'slide' }] });
  await same(page, async () => { await position([a, b]); await page.getByRole('button', { name: 'Left edge' }).click(); }, 'arrange', { steps: [{ do: 'align', ids: [a, b], edge: 'left', to: 'each_other' }] });
});

test('parts: copied, grouped, locked', async ({ page, request }) => {
  const ids = await openCarousel(page, await copyOf(request, 'Template beige-line-art'));
  await openSlide(page, ids[1]!);
  const title = await page.evaluate(() => { const c = window.__carousel; const { pageId } = c.state(); return c.ids(pageId).filter((id) => /^(H1|H2|P)$/.test(c.element(pageId, id)?.tagName ?? '')); });
  const [a, b] = title as [string, string];
  const select = (list: string[]) => page.evaluate((x) => window.__carousel.choose(x), list);
  await same(page, async () => { await select([a]); await page.keyboard.press('ControlOrMeta+d'); }, 'arrange', { steps: [{ do: 'duplicate', ids: [a] }] });
  await same(page, async () => { await select([a, b]); await page.keyboard.press('ControlOrMeta+g'); }, 'arrange', { steps: [{ do: 'group', ids: [a, b] }] });
  await same(page, async () => { await select([a]); await page.keyboard.press('Alt+Shift+KeyL'); }, 'arrange', { steps: [{ do: 'lock', ids: [a] }] });
});

test('a template: its look is the look of the panel', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  const look = page.getByRole('button', { name: 'Look of Beige Line Art', exact: true });
  await same(page, async () => { await look.click(); await expect(look).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 }); }, 'use_template', { template: 'Beige Line Art', pageId: null, take: 'look' });
});

test('the slides of a template: the view opens, and what is taken there is what the panel takes', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  const wish = { template: 'Beige Line Art', pageId: null };
  const before = await now(page);
  const reviewed = () => page.locator('[data-review][aria-busy="false"]').waitFor({ timeout: 90_000 });
  const take = async () => { await reviewed(); await page.getByRole('button', { name: 'Use these slides' }).click(); await expect(page.locator('[data-review]')).toHaveCount(0); await saved(page); };
  await ask(page, 'use_template', { ...wish, take: 'slides' });
  // It opens by itself, and nothing has changed yet.
  await reviewed();
  expect(differences(before, await now(page))).toEqual([]);
  await expect(page.getByRole('dialog')).toContainText('Beige Line Art with your words');
  await take();
  const byChat = await now(page);
  await undoAll(page, before);
  // Closed or taken, the line in the chat opens it again. After a reload it does not open by itself.
  await page.reload();
  const again = chat(page).getByRole('button', { name: 'See it with my words' });
  await expect(again).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await again.click();
  await reviewed();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'See it with my words' }).last().click();
  await take();
  expect(differences(plain(byChat), plain(await now(page)))).toEqual([]);
});

test('slides: a copy and an empty one', async ({ page, request }) => {
  const ids = await openCarousel(page, await copyOf(request, 'Template beige-line-art'));
  await openSlide(page, ids[2]!);
  await same(page, async () => { await page.getByRole('button', { name: 'Add a slide' }).click(); }, 'edit_slides', { changes: [{ op: 'empty', afterPageId: ids[2] }] });
  await openSlide(page, ids[2]!);
  await same(page, async () => {
    // The slide itself: one step up from a part of it.
    await openSlide(page, ids[2]!);
    await page.evaluate(() => window.__carousel.selectGround());
    await page.keyboard.press('ControlOrMeta+d');
  }, 'edit_slides', { changes: [{ op: 'copy', pageId: ids[2] }] });
});

test('words that are hard to read are made readable as with the button', async ({ page, request }) => {
  const ids = await openCarousel(page, await copyOf(request, 'Template beige-line-art'));
  await openSlide(page, ids[1]!);
  const title = await page.evaluate(() => { const c = window.__carousel; const { pageId } = c.state(); return c.ids(pageId).find((id) => /^(H1|H2|P)$/.test(c.element(pageId, id)?.tagName ?? ''))!; });
  await ask(page, 'apply_edit', { ops: [{ op: 'set', id: title, path: 'style.color', valueJson: '"$bg"' }] });
  await page.waitForFunction(() => !window.__carousel.reading().asking && window.__carousel.reading().texts.some((t) => t.use), null, { timeout: 60_000 });
  await same(page, async () => { await page.locator('[data-hard-to-read]').click(); await page.getByRole('button', { name: /^Make .*readable$/ }).click(); }, 'make_readable', { asked: 'Please do make_readable', pageIds: null });
});
