import { expect, test } from '@playwright/test';
import { sources } from './designs.ts';
import { boxes, changes, drag, live, mod, notices, openPost, pageAt, saved } from './kit.ts';

/** A handle of every part is pulled: the opposite edge stays, neighbours stay, one undo brings it back, and saved = seen. */
test.describe.configure({ timeout: 180_000 });

for (const source of sources()) {
  test(`parts of ${source.name} can be stretched`, async ({ page, request }) => {
    const id = await source.make(request);
    const [pageId] = (await openPost(page, id)) as [string];
    await pageAt(page);
    const wrong: string[] = [];
    const covered: string[] = [];
    let count = 0;
    /** `keep`: every change stays, so that all of them are saved together; else each is taken back at once. */
    const stretch = async (parts: string[], keep: boolean) => { for (const part of parts) {
      await page.evaluate((x) => window.__editor.select(x), part);
      await page.waitForTimeout(30);
      const which = await page.locator('[data-handle]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.handle!).filter((h) => h !== 'turn'));
      const kind = which.includes('1,1') && count % 2 ? '1,1' : which.includes('1,0') ? '1,0' : which[2] ?? which[0];
      // The first one that is not under the bar or outside the canvas.
      const free = await page.evaluate((list) => list.find((h) => {
        const b = document.querySelector(`[data-handle="${h}"]`)!.getBoundingClientRect();
        return (document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) as HTMLElement | null)?.dataset.handle === h;
      }), kind ? [kind, ...which] : []);
      if (!free) { covered.push(part); continue; }
      const { f, inside, around, flows } = await page.evaluate(({ p, x }) => {
        const el = window.__editor.element(p, x)!;
        const up: string[] = [];
        for (let e = el.parentElement?.closest('[data-vb-id]'); e; e = e.parentElement?.closest('[data-vb-id]')) up.push(e.getAttribute('data-vb-id')!);
        return {
          f: window.__editor.live().frame!, inside: Array.from(el.querySelectorAll('[data-vb-id]')).map((e) => e.getAttribute('data-vb-id')!), around: up,
          flows: !(el as SVGElement).ownerSVGElement && getComputedStyle(el).position !== 'absolute',
        };
      }, { p: pageId, x: part });
      const [hx, hy] = free.split(',').map(Number) as [number, number];
      const b = (await page.locator(`[data-handle="${free}"]`).first().boundingBox())!;
      const before = await boxes(page, pageId);
      // Outwards, along the sides of a turned part.
      const r = (f.angle * Math.PI) / 180;
      const [u, v] = [22 * hx, (hx ? 9 : 22) * hy];
      await page.keyboard.down(mod);
      await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: u * Math.cos(r) - v * Math.sin(r), y: u * Math.sin(r) + v * Math.cos(r) }, 2);
      await page.keyboard.up(mod);
      count++;
      const now = await boxes(page, pageId);
      const g = await live(page);
      const corner = (q: typeof f, x: number, y: number) => { const t = (q.angle * Math.PI) / 180; const [m, n] = [(x * q.w) / 2, (y * q.h) / 2]; return [q.cx + m * Math.cos(t) - n * Math.sin(t), q.cy + m * Math.sin(t) + n * Math.cos(t)] as const; };
      const [p0, p1] = [corner(f, -hx || -1, -hy || -1), corner(g, -hx || -1, -hy || -1)];
      if (Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) > 1.5) wrong.push(`${part} ${free}: fixed side went from ${p0.map((n) => n.toFixed(1))} to ${p1.map((n) => n.toFixed(1))}`);
      if (hx ? g.w < f.w - 1 : g.h < f.h - 1) wrong.push(`${part} ${free}: became smaller, ${f.w.toFixed(1)} × ${f.h.toFixed(1)} → ${g.w.toFixed(1)} × ${g.h.toFixed(1)}`);
      // In a row or stack the neighbours make room; everywhere else they stay.
      const others = flows ? [] : changes(before, now).filter((c) => { const k = c.split(' ')[0]!; return k !== part && !inside.includes(k) && !around.includes(k); });
      if (others.length) wrong.push(`${part} ${free}: also changed ${others.slice(0, 3).join('; ')}`);
      if (changes(before, now, 0.1).length) {
        await page.keyboard.press(`${mod}+z`);
        const back = changes(before, await boxes(page, pageId), 0.1);
        if (back.length) wrong.push(`${part} ${free}: not undone, ${back.slice(0, 3).join('; ')}`);
        if (keep) await page.keyboard.press(`${mod}+Shift+z`);
      }
    } };
    await stretch(await page.evaluate((p) => window.__editor.ids(p), pageId), true);
    const seen = await boxes(page, pageId);
    await saved(page);
    const told = await notices(page);
    await openPost(page, id);
    const lost = changes(seen, await boxes(page, pageId));
    // What the parts before it had pushed off the page is tried again on a fresh copy.
    const again = covered.splice(0);
    if (again.length) {
      await openPost(page, await source.make(request));
      await pageAt(page);
      await stretch(again, false);
      await saved(page);
      expect.soft(covered, 'no handle to take').toEqual([]);
    }
    console.log(`${source.name}: ${count} parts stretched, ${covered.length} without a free handle [${covered.slice(0, 6).join(', ')}], ${wrong.length} wrong, ${lost.length} different after reload`);
    expect.soft(wrong).toEqual([]);
    expect.soft(lost, 'after a reload').toEqual([]);
    expect.soft(told).toEqual([]);
  });
}
