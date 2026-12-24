import { expect, test } from '@playwright/test';
import { boxes, copyOf, drag, openCarousel, openSlide, projects, saved, type Boxes } from './kit';

/** Plan phase 1, "done when": every part of every carousel can be dragged, lands where it was let go, moves nothing else, and is there after a reload. */

const made = projects();

/** Each half works on a copy of its own, so that both can run at the same time. */
for (const project of made) for (const half of [0, 1]) {
  test(`every part of ${project.name} can be dragged, half ${half + 1}`, async ({ page, request }) => {
    const copy = await copyOf(request, project.name);
    const all = await openCarousel(page, copy);
    const pages = all.filter((_, i) => i % 2 === half);
    const wrong: string[] = [];
    const after: Record<string, Boxes> = {};
    let count = 0;
    for (const pageId of pages) {
      const n = all.indexOf(pageId);
      const at = await openSlide(page, pageId);
      const ids = await page.evaluate((id) => window.__carousel.ids(id), pageId);
      let before = await boxes(page, pageId);
      for (const id of ids) {
        await page.evaluate((x) => window.__carousel.select(x), id);
        await page.waitForFunction((x) => window.__carousel.state().selection === x && window.__carousel.live().frame, id);
        const { frame, inside, groups } = await page.evaluate(({ p, x }) => ({ frame: window.__carousel.live().frame!, inside: Array.from(window.__carousel.element(p, x)!.querySelectorAll('[data-vb-id]')).map((e) => e.getAttribute('data-vb-id')!),
          // The outline of a group in a drawing is whatever is in it, so it changes with the part.
          groups: ((e) => { const out: string[] = []; for (let g = e.parentElement?.closest('g[data-vb-id]'); g; g = g.parentElement?.closest('g[data-vb-id]')) out.push(g.getAttribute('data-vb-id')!); return out; })(window.__carousel.element(p, x)!) }), { p: pageId, x: id });
                // Towards the middle of the slide, by whole screen pixels.
        const by = { x: frame.cx < 540 ? 19 : -19, y: frame.cy < 675 ? 13 : -13 };
        // The middle of the part, or of the piece of it that is still on the slide.
        const own = before[id]!;
        const hold = (c: number, from: number, size: number, end: number) => (c > 4 && c < end - 4 ? c : (Math.max(0, from) + Math.min(end, from + size)) / 2);
        const grab = { x: at.x + hold(frame.cx, own[0], own[2], 1080) * at.scale, y: at.y + hold(frame.cy, own[1], own[3], 1350) * at.scale };
        await page.keyboard.down('Meta'); // without snapping
        await drag(page, grab, by, 3);
        await page.keyboard.up('Meta');
        count++;
        const now = await boxes(page, pageId);
        const [dx, dy] = [by.x / at.scale, by.y / at.scale];
        const moved = new Set([id, ...inside]);
        const bad = Object.keys(before).filter((k) => {
          if (groups.includes(k)) return false;
          const [a, b] = [before[k]!, now[k]];
          if (!b) return true;
          const [ex, ey] = moved.has(k) ? [dx, dy] : [0, 0];
          return Math.abs(b[0] - a[0] - ex) > 1 || Math.abs(b[1] - a[1] - ey) > 1 || Math.abs(b[2] - a[2]) > 1 || Math.abs(b[3] - a[3]) > 1;
        });
        if (bad.length) wrong.push(`slide ${n + 1} ${id}: ${bad.slice(0, 3).map((k) => `${k} ${before[k]!.map((v) => v.toFixed(1))} → ${now[k]?.map((v) => v.toFixed(1))}`).join('; ')} (wanted ${dx.toFixed(1)}, ${dy.toFixed(1)})`);
        before = now;
      }
      after[pageId] = await boxes(page, pageId);
    }
    await saved(page);
    const notices = await page.evaluate(() => window.__carousel.state().notices.map((x) => x.text));
    const times = await page.evaluate(() => [...window.__carousel.stepTimes].sort((a, b) => a - b));
    await openCarousel(page, copy);
    const lost: string[] = [];
    for (const pageId of pages) {
      const now = await boxes(page, pageId);
      for (const [k, a] of Object.entries(after[pageId]!)) if (!now[k] || a.some((v, i) => Math.abs(v - now[k]![i]!) > 1)) lost.push(`${k} ${a.map((v) => v.toFixed(1))} → ${now[k]?.map((v) => v.toFixed(1))}`);
    }
    const p = (q: number) => times[Math.floor((times.length - 1) * q)]!.toFixed(1);
    console.log(`${project.name}, half ${half + 1}: ${count} parts dragged, ${wrong.length} wrong, ${lost.length} different after reload; step ms: middle ${p(0.5)}, 99% ${p(0.99)}, slowest ${p(1)}`);
    expect.soft(wrong).toEqual([]);
    expect.soft(lost).toEqual([]);
    expect.soft(notices).toEqual([]);
    expect(Number(p(0.99))).toBeLessThan(16);
  });
}
