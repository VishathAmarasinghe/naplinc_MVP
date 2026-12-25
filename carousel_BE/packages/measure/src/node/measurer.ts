import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium, type Browser, type Page, type Route } from 'playwright';
import { CANVAS, type PageMeasurement } from '@vb/schema';
import { measurePage } from '../dom/index.ts';

export interface Measurer {
  measure(html: string, pageId: string): Promise<PageMeasurement>;
  /** PNG 1080x1350. */
  screenshot(html: string, opts?: { hideText?: boolean; onlyText?: boolean }): Promise<Buffer>;
  /** One page per html, 1080x1350 px, backgrounds printed. */
  pdf(htmls: string[]): Promise<Buffer>;
  /** Calls the function `call` that `script` leaves behind, in an empty page that can read the same files. */
  run(script: string, call: string, input: unknown): Promise<unknown>;
  close(): Promise<void>;
}

export type MeasurerOptions = {
  filesRoot: string;
  /** Default 'http://vb.local/files'. */
  baseUrl?: string;
  /** Default 3. */
  poolSize?: number;
  /** Called with the URL of every request that was aborted (anything outside baseUrl). */
  onBlocked?: (url: string) => void;
};

const TYPES: Record<string, string> = {
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
};

const HIDE_TEXT = '[data-vb-page] *{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important} svg text{fill:transparent!important}';
/** Only the words, black on white: which pixels are letters, whatever lies over or under them. */
const ONLY_TEXT = 'html,body,[data-vb-page]{background:#fff!important} [data-vb-page] *{background:none!important;border-color:transparent!important;box-shadow:none!important;text-shadow:none!important;opacity:1!important;color:#000!important;-webkit-text-fill-color:#000!important} [data-vb-page] [data-vb-hollow],[data-vb-page] [data-vb-hollow] *{-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:#000!important} [data-vb-page] img{visibility:hidden!important} [data-vb-page] svg *{fill:none!important;stroke:none!important} [data-vb-page] svg text,[data-vb-page] svg tspan{fill:#000!important}';
/** The words over a picture of the slide: too faint to be seen, but there to be selected and searched. */
const FAINT_TEXT = 'html,body,[data-vb-page]{background:none!important} [data-vb-page] *{background:none!important;border-color:transparent!important;box-shadow:none!important;text-shadow:none!important;filter:none!important;color:rgba(0,0,0,.004)!important;-webkit-text-fill-color:rgba(0,0,0,.004)!important;-webkit-text-stroke:0!important} [data-vb-page] img{visibility:hidden!important} [data-vb-page] svg *{fill:none!important;stroke:none!important} [data-vb-page] svg text,[data-vb-page] svg tspan{fill:rgba(0,0,0,.004)!important}';
/** Patterns and soft shadows are drawn in another size or place by some PDF viewers, Apple's among them. */
const drawnApart = () => !!document.querySelector('pattern') || Array.from(document.querySelectorAll('[data-vb-page],[data-vb-page] *')).some((el) => {
  const s = getComputedStyle(el);
  const tiled = s.backgroundImage !== 'none' && /px/.test(s.backgroundSize) && !/no-repeat/.test(s.backgroundRepeat);
  return s.textShadow !== 'none' || tiled || /data:image\/svg\+xml|conic-gradient/.test(s.backgroundImage);
});
// tsx/esbuild may wrap functions with __name(); the page has no such helper, so define a no-op one.
const NAME_SHIM = 'window.__name = window.__name || function (f) { return f; };';

export async function createMeasurer(opts: MeasurerOptions): Promise<Measurer> {
  const root = resolve(opts.filesRoot);
  const baseUrl = (opts.baseUrl ?? 'http://vb.local/files').replace(/\/+$/, '');
  const size = Math.max(1, opts.poolSize ?? 3);
  const browser: Browser = await chromium.launch();
  const contextOf = async (deviceScaleFactor: number) => {
    const c = await browser.newContext({ viewport: { width: CANVAS.w, height: CANVAS.h }, deviceScaleFactor });
    await c.addInitScript(NAME_SHIM);
    await c.route('**/*', files);
    return c;
  };
  const files = async (route: Route) => {
    const url = route.request().url();
    if (!url.startsWith(baseUrl + '/')) {
      opts.onBlocked?.(url);
      return route.abort();
    }
    let rel: string;
    try {
      rel = decodeURIComponent(new URL(url).pathname.slice(new URL(baseUrl + '/').pathname.length));
    } catch {
      return route.fulfill({ status: 400, body: 'bad path' });
    }
    const file = resolve(root, rel);
    if (file !== root && !file.startsWith(root + sep)) return route.fulfill({ status: 403, body: 'outside files root' });
    try {
      const body = await readFile(file);
      return route.fulfill({ status: 200, body, headers: { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' } });
    } catch {
      return route.fulfill({ status: 404, body: 'not found' });
    }
  };
  const context = await contextOf(1);

  const free: Page[] = [];
  for (let i = 0; i < size; i++) free.push(await context.newPage());
  const waiting: ((p: Page) => void)[] = [];
  const take = () => new Promise<Page>((res) => { const p = free.pop(); if (p) res(p); else waiting.push(res); });
  const give = (p: Page) => { const w = waiting.shift(); if (w) w(p); else free.push(p); };
  const withPage = async <T>(fn: (p: Page) => Promise<T>): Promise<T> => {
    const p = await take();
    try { return await fn(p); } finally { give(p); }
  };

  const load = async (p: Page, html: string) => {
    await p.setContent(html, { waitUntil: 'load' });
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
    });
  };

  /** The slide at twice its size, for a PDF that is looked at closely. */
  const sharp = async (html: string): Promise<Buffer> => {
    const c = await contextOf(2);
    try {
      const p = await c.newPage();
      await load(p, html);
      return await p.screenshot({ type: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: CANVAS.w, height: CANVAS.h } });
    } finally { await c.close(); }
  };

  return {
    measure: (html, pageId) => withPage(async (p) => {
      await load(p, html);
      return (await p.evaluate(measurePage, pageId)) as PageMeasurement;
    }),
    screenshot: (html, o) => withPage(async (p) => {
      await load(p, html);
      if (o?.hideText) await p.addStyleTag({ content: HIDE_TEXT });
      if (o?.onlyText) await p.addStyleTag({ content: ONLY_TEXT });
      return p.screenshot({ type: 'png', clip: { x: 0, y: 0, width: CANVAS.w, height: CANVAS.h } });
    }),
    pdf: (htmls) => withPage(async (p) => {
      // Each page is its own document, so each goes in its own iframe; one iframe per printed page.
      const frames = htmls.map((h) => `<iframe srcdoc="${h.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" style="display:block;border:0;width:${CANVAS.w}px;height:${CANVAS.h}px;break-after:page"></iframe>`).join('');
      await p.setContent(`<!doctype html><html><head><style>@page{size:${CANVAS.w}px ${CANVAS.h}px;margin:0}*{margin:0;padding:0}</style></head><body>${frames}</body></html>`, { waitUntil: 'load' });
      for (const f of p.frames().slice(1)) {
        await f.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(Array.from(document.images).map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
        });
      }
      // Such a slide goes in as a sharp picture, so that it looks the same in every viewer.
      for (const [i, f] of p.frames().slice(1).entries()) {
        if (!(await f.evaluate(drawnApart))) continue;
        const jpeg = (await sharp(htmls[i]!)).toString('base64');
        await f.addStyleTag({ content: FAINT_TEXT });
        await f.evaluate(async (src) => {
          const img = document.createElement('img');
          img.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:100vh';
          img.src = src;
          document.body.prepend(img);
          await img.decode();
        }, `data:image/jpeg;base64,${jpeg}`);
      }
      return p.pdf({ width: `${CANVAS.w}px`, height: `${CANVAS.h}px`, printBackground: true, margin: { top: '0', right: '0', bottom: '0', left: '0' } });
    }),
    run: (script, call, input) => withPage(async (p) => {
      await p.goto('about:blank');
      await p.setContent('<!doctype html><html><head></head><body style="margin:0"></body></html>');
      await p.addScriptTag({ content: script });
      try {
        return await p.evaluate(([name, data]) => (globalThis as unknown as Record<string, (x: unknown) => unknown>)[name as string]!(data), [call, input] as const);
      } finally {
        // The next one gets a page without what this one left.
        await p.goto('about:blank');
      }
    }),
    close: async () => { await browser.close(); },
  };
}
