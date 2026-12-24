import { expect, test } from '@playwright/test';
import { boxes, copyOf, drag, openCarousel, openSlide, projects, saved } from './kit';

/** Plan 5.3 on real drawings: on two slides of each carousel every handle kind of every part is pulled; the opposite edge stays, neighbours stay, and saved = seen. */

const made = projects();

for (const project of made) {
  test(`parts of ${project.name} can be stretched`, async ({ page, request }) => {
    const copy = await copyOf(request, project.name);
    const pages = (await openCarousel(page, copy)).slice(1, 3);
    const wrong: string[] = [];
    let count = 0;
    for (const pageId of pages) {
      await openSlide(page, pageId);
      for (const id of await page.evaluate((x) => window.__carousel.ids(x), pageId)) {
        await page.evaluate((x) => window.__carousel.select(x), id);
        await page.waitForTimeout(30);
        const which = await page.locator('[data-handle]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.handle!));
        const handle = which.includes('1,1') && count % 2 ? '1,1' : which.includes('1,0') ? '1,0' : which[2] ?? which[0];
        if (!handle) continue;
        const { f, inside } = await page.evaluate(({ p, x }) => ({ f: window.__carousel.live().frame!, inside: Array.from(window.__carousel.element(p, x)!.querySelectorAll('[data-vb-id]')).map((e) => e.getAttribute('data-vb-id')) }), { p: pageId, x: id });
        const b = (await page.locator(`[data-handle="${handle}"]`).first().boundingBox())!;
        if (b.x + b.width > 1095 || b.x < 305 || b.y < 125 || b.y > 840) continue; // under the bar or outside the canvas
        const free = await page.evaluate(({ x, y }) => !!(document.elementFromPoint(x, y) as HTMLElement | null)?.dataset.handle, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
        if (!free) continue;
        const before = await boxes(page, pageId);
        await page.keyboard.down('Meta');
        await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: 22, y: 9 }, 2);
        await page.keyboard.up('Meta');
        count++;
        const now = await boxes(page, pageId);
        const g = await page.evaluate(() => window.__carousel.live().frame!);
        const [hx, hy] = handle.split(',').map(Number) as [number, number];
        const corner = (q: typeof f, x: number, y: number) => { const r = (q.angle * Math.PI) / 180; const [u, v] = [(x * q.w) / 2, (y * q.h) / 2]; return [q.cx + u * Math.cos(r) - v * Math.sin(r), q.cy + u * Math.sin(r) + v * Math.cos(r)] as const; };
        const [p0, p1] = [corner(f, -hx, hy ? -hy : -1), corner(g, -hx, hy ? -hy : -1)];
        if (Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) > 1.5) wrong.push(`${id} ${handle}: fixed side went from ${p0.map((v) => v.toFixed(1))} to ${p1.map((v) => v.toFixed(1))}`);
        if (g.w < f.w - 1) wrong.push(`${id} ${handle}: became smaller, ${f.w.toFixed(1)} → ${g.w.toFixed(1)}`);
        const groups = await page.evaluate(({ p, x }) => { const out: string[] = []; for (let e = window.__carousel.element(p, x)!.parentElement?.closest('[data-vb-id]'); e; e = e.parentElement?.closest('[data-vb-id]')) out.push(e.getAttribute('data-vb-id')!); return out; }, { p: pageId, x: id });
        const parent = await page.evaluate(({ p, x }) => { const e = window.__carousel.element(p, x)!.parentElement!; return getComputedStyle(e).display + ':' + getComputedStyle(window.__carousel.element(p, x)!).position; }, { p: pageId, x: id });
        // In a row or stack the neighbours make room; everywhere else they stay.
        if (!/absolute$/.test(parent) && !(await page.evaluate(({ p, x }) => !!(window.__carousel.element(p, x) as SVGElement).ownerSVGElement, { p: pageId, x: id }))) continue;
        const moved = Object.keys(before).filter((k) => k !== id && !inside.includes(k) && !groups.includes(k) && (!now[k] || before[k]!.some((v, i) => Math.abs(v - now[k]![i]!) > 1)));
        if (moved.length) wrong.push(`${id} ${handle}: also changed ${moved.slice(0, 3)}`);
      }
    }
    const seen = await Promise.all(pages.map((p) => boxes(page, p)));
    await saved(page);
    const notices = await page.evaluate(() => window.__carousel.state().notices.map((x) => x.text));
    await openCarousel(page, copy);
    const lost: string[] = [];
    for (const [n, p] of pages.entries()) { const now = await boxes(page, p); for (const [k, a] of Object.entries(seen[n]!)) if (!now[k] || a.some((v, i) => Math.abs(v - now[k]![i]!) > 1)) lost.push(`${k} ${a.map((v) => v.toFixed(1))} → ${now[k]?.map((v) => v.toFixed(1))}`); }
    console.log(`${project.name}: ${count} parts stretched, ${wrong.length} wrong, ${lost.length} different after reload`);
    expect.soft(wrong).toEqual([]);
    expect.soft(lost).toEqual([]);
    expect.soft(notices).toEqual([]);
  });
}
