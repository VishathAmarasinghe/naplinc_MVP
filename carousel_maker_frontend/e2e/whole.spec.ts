import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { boxes, copyOf, drag, openCarousel, openSlide, saved } from './kit';

/** Plan phase 2, "done when": a slide can be rebuilt by hand, the picture of the export equals the canvas, and any mix of edits can be taken back. */

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
type D = { pages: { id: string; root: { id: string; children?: unknown[] } }[] };
const design = (page: Page): Promise<D> => page.evaluate(() => window.__carousel.state().view.design as unknown as D);
const chosen = (page: Page) => page.evaluate(() => window.__carousel.state().chosen);
const notices = (page: Page) => page.evaluate(() => window.__carousel.state().notices.map((n) => n.text));

/** The PNG files of the export; every text is accepted as it is, because no model checks them here. */
async function exported(request: APIRequestContext, id: string): Promise<string[]> {
  for (let i = 0; i < 3; i++) {
    const res = await request.post(`/api/projects/${id}/export`, { data: { format: 'png' } });
    const body = await res.json() as { files?: { url: string }[]; error?: string; report?: { texts: { partId: string; verdict: string; accepted: boolean }[] } };
    if (res.ok()) return body.files!.map((f) => f.url);
    expect(body.error, JSON.stringify(body)).toBe('claims_open');
    for (const t of body.report!.texts) if (!t.accepted && t.verdict !== 'supported') await request.post(`/api/projects/${id}/claims/accept`, { data: { partId: t.partId, accept: true } });
  }
  throw new Error('the export stays closed');
}

/** The canvas of every slide in its own size against its exported PNG: the largest share of pixels that differ clearly. */
async function differs(page: Page, request: APIRequestContext, browser: Browser, baseURL: string, id: string): Promise<number> {
  await saved(page);
  const files = await exported(request, id);
  const slides = await page.evaluate(() => window.__carousel.state().view.design.pages.map((p) => `<!doctype html>${(document.querySelector(`[data-slide="${p.id}"] iframe`) as HTMLIFrameElement).contentDocument!.documentElement.outerHTML}`));
  expect(files).toHaveLength(slides.length);
  const shot = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await shot.goto(`${baseURL}/api/brand`); // so that the paths of fonts and pictures are right
  let worst = 0;
  for (const [i, html] of slides.entries()) {
    await shot.setContent(html, { waitUntil: 'load' });
    await shot.evaluate(() => document.fonts.ready.then(() => undefined));
    const [own, png] = [await shot.screenshot(), await (await request.get(files[i]!)).body()];
    worst = Math.max(worst, await shot.evaluate(async ([a, b]) => {
      const read = async (s: string) => { const g = new Image(); g.src = `data:image/png;base64,${s}`; await g.decode(); const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d')!; x.drawImage(g, 0, 0); return { data: x.getImageData(0, 0, 1080, 1350).data, w: g.naturalWidth, h: g.naturalHeight }; };
      const [p, q] = [await read(a!), await read(b!)];
      if (q.w !== 1080 || q.h !== 1350) throw new Error(`the export is ${q.w} × ${q.h}`);
      let n = 0;
      for (let k = 0; k < p.data.length; k += 4) if (Math.abs(p.data[k]! - q.data[k]!) + Math.abs(p.data[k + 1]! - q.data[k + 1]!) + Math.abs(p.data[k + 2]! - q.data[k + 2]!) > 30) n++;
      return n / (1080 * 1350);
    }, [own.toString('base64'), png.toString('base64')]));
  }
  await shot.close();
  return worst;
}

test('a slide is rebuilt by hand, without the chat, and the exported picture is the canvas', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(90_000);
  const id = await copyOf(request, 'Real 5');
  const [first] = await openCarousel(page, id) as [string];
  const at = await openSlide(page, first);
  expect(await differs(page, request, browser, baseURL!, id), 'as it was').toBeLessThan(0.0005);
  await page.mouse.click(at.x + 5, at.y + 5);
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.press('Delete');
  expect((await design(page)).pages[0]!.root.children).toEqual([]);

  const put = async (x: number, y: number) => { for (const [k, v] of [['X', x], ['Y', y]] as const) { const f = page.getByLabel(k, { exact: true }); await f.fill(String(v)); await f.press('Enter'); } };
  const add = async (name: string) => { await page.getByRole('tab', { name: 'add' }).click(); await page.getByRole('button', { name, exact: true }).click(); };
  const tab = () => page.getByRole('tab', { name: 'part' }).click();
  await add('Box with round corners');
  await tab();
  await page.getByLabel('Width').fill('936'); await page.getByLabel('Width').press('Enter');
  await page.getByLabel('Height').fill('560'); await page.getByLabel('Height').press('Enter');
  await put(72, 560);
  await add('Add a title');
  await page.keyboard.type('Five steps to a better review');
  await page.keyboard.press('Escape');
  await tab();
  await put(72, 130);
  await add('Add body text');
  await page.keyboard.type('Write it down');
  await page.getByRole('button', { name: 'List with dots' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ask what made it possible');
  await page.keyboard.press(`${mod}+a`);
  await page.getByRole('button', { name: 'Underline' }).click();
  await page.keyboard.press('Escape');
  await tab();
  await put(140, 640);
  await page.getByRole('button', { name: 'Highlight', exact: true }).click();
  await page.getByLabel('Colour code').last().fill('#FFE08A');
  await page.getByLabel('Colour code').last().press('Enter');
  await page.getByLabel('Roundness').fill('60');
  await page.keyboard.press('Escape');
  await add('Arrow');
  await tab();
  await page.getByLabel('Angle').fill('-20'); await page.getByLabel('Angle').press('Enter');
  await put(420, 900);
  await page.getByRole('tab', { name: 'add' }).click();
  await page.getByLabel('Search icons').fill('check');
  await page.getByRole('button', { name: /^Icon .*check/ }).first().click();
  await expect.poll(async () => { const [x] = await chosen(page); return x && page.evaluate(([p, i]) => !!window.__carousel.element(p!, i!)?.querySelector('svg'), [first, x]); }).toBe(true);
  await tab();
  await put(780, 660);
  expect((await design(page)).pages[0]!.root.children).toHaveLength(5);
  expect(await notices(page)).toEqual([]);
  expect(await differs(page, request, browser, baseURL!, id), 'rebuilt').toBeLessThan(0.0005);
  await page.screenshot({ path: test.info().outputPath('rebuilt.png') });
});

/** The same numbers every time, so that a failure can be looked at. */
const dice = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

for (const [i, name] of ['Real 1', 'Real 3', 'Real 5', 'Template dark-tape-labels'].entries()) {
  test(`forty edits of all kinds on ${name}: nothing refused, the server has the same, and undo brings everything back`, async ({ page, request, browser, baseURL }) => {
    test.setTimeout(120_000);
    const roll = dice(Number(process.env.E2E_SEED ?? 7) + i);
    const one = <T,>(list: T[]): T => list[Math.floor(roll() * list.length)]!;
    const id = await copyOf(request, name);
    const pages = await openCarousel(page, id);
    const was = JSON.stringify((await design(page)).pages);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const done: string[] = [];
    let slide = pages[0]!;
    let at = await openSlide(page, slide);
    const hook = (ids: string[]) => page.evaluate((x) => window.__carousel.choose(x), ids);
    const press = (k: string) => page.keyboard.press(k);
    const edits: Record<string, () => Promise<unknown>> = {
      move: async () => { const f = await page.evaluate(() => window.__carousel.live().frame); if (f) await drag(page, { x: at.x + Math.min(1070, Math.max(10, f.cx)) * at.scale, y: at.y + Math.min(1340, Math.max(10, f.cy)) * at.scale }, { x: 30 - roll() * 60, y: 30 - roll() * 60 }, 2); },
      corner: async () => { const h = page.locator('[data-handle="1,1"]'); if (!(await h.count())) return; const b = (await h.boundingBox())!; await drag(page, { x: b.x + 6, y: b.y + 6 }, { x: 14 - roll() * 30, y: 14 - roll() * 30 }, 2); },
      side: async () => { const h = page.locator('[data-handle="1,0"]'); if (!(await h.count())) return; const b = (await h.boundingBox())!; await drag(page, { x: b.x + 3, y: b.y + 9 }, { x: 20 - roll() * 50, y: 0 }, 2); },
      turn: async () => { const f = page.getByLabel('Angle'); if (!(await f.count())) return; await f.fill(String(Math.round(roll() * 60 - 30))); await f.press('Enter'); },
      nudge: () => press(one(['ArrowLeft', 'Shift+ArrowDown', 'ArrowUp'])),
      duplicate: () => press(`${mod}+d`),
      forward: () => press(`${mod}+BracketRight`),
      back: () => press(`${mod}+Alt+BracketLeft`),
      group: () => press(`${mod}+g`),
      align: async () => { const b = page.getByRole('button', { name: 'Middle edge' }); if (await b.count()) await b.click(); },
      copy: async () => { await press(`${mod}+c`); slide = one(pages); at = await openSlide(page, slide); await press(`${mod}+v`); },
      larger: async () => { const b = page.getByRole('button', { name: 'Larger' }); if (await b.count()) await b.click(); },
      underline: async () => { const b = page.getByRole('button', { name: 'Underline' }); if (await b.count()) await b.click(); },
      list: async () => { const b = page.getByRole('button', { name: 'List with dots' }); if (await b.count()) await b.click(); },
      hide: async () => { const b = page.locator('[data-layer]').first().getByRole('button', { name: /^(Hide|Show) / }); if (await b.count()) await b.click(); },
      lock: async () => { await press('Alt+Shift+KeyL'); await press('Alt+Shift+KeyL'); },
      remove: () => press('Delete'),
      slide: async () => { await page.getByRole('button', { name: 'Add a slide' }).click(); slide = await page.evaluate(() => window.__carousel.state().pageId); at = await openSlide(page, slide); },
    };
    const names = Object.keys(edits);
    for (let n = 0; n < 40; n++) {
      const ids = await page.evaluate((p) => window.__carousel.ids(p), slide);
      const some = roll() < 0.3 ? [one(ids), one(ids)] : [one(ids)];
      if (some[0]) await hook(some.filter(Boolean));
      await page.waitForTimeout(20);
      const what = n < names.length ? names[n]! : one(names);
      done.push(`${what} ${some.join('+')} on ${slide}`);
      const before = await notices(page);
      await edits[what]!();
      const told = (await notices(page)).filter((t) => !before.includes(t) && !/at most|cannot go there without/.test(t));
      expect(told, done.slice(-3).join('\n')).toEqual([]);
    }
    expect(errors).toEqual([]);
    await page.waitForTimeout(700);
    const mine = JSON.stringify((await design(page)).pages);
    await saved(page);
    const theirs = (await (await request.get(`/api/projects/${id}`)).json() as { design: D }).design;
    expect(theirs.pages, 'the server has the same').toEqual(JSON.parse(mine));
    expect(await differs(page, request, browser, baseURL!, id), 'canvas and picture').toBeLessThan(0.0005);
    // What is drawn is what a new drawing of the same design would be.
    const seen = await boxes(page, slide);
    await openCarousel(page, id);
    const fresh = await boxes(page, slide);
    for (const [k, v] of Object.entries(seen)) for (const [j, x] of v.entries()) expect(Math.abs(x - fresh[k]![j]!), `${k} after reload`).toBeLessThan(1);
    const undo = page.getByRole('button', { name: 'Undo' });
    for (let n = 0; n < 90 && (await undo.isEnabled()); n++) { await undo.click(); await page.waitForTimeout(15); }
    await saved(page);
    expect((await design(page)).pages).toEqual(JSON.parse(was));
    expect(errors).toEqual([]);
  });
}
