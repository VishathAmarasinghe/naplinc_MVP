import { expect, test } from '@playwright/test';
import { sources } from './designs.ts';
import { boxes, changes, drag, mod, notices, openPost, pageAt, saved } from './kit.ts';

/** Every visible part of every template (and of saved posts) can be dragged, lands where it was let go, moves nothing else, and is there after a reload. */
test.describe.configure({ timeout: 180_000 });

for (const source of sources()) {
  test(`every part of ${source.name} can be dragged`, async ({ page, request }) => {
    const id = await source.make(request);
    const [pageId] = (await openPost(page, id)) as [string];
    const at = await pageAt(page);
    const first = await boxes(page, pageId);
    const wrong: string[] = [];
    let count = 0;
    let before = first;
    for (const part of await page.evaluate((p) => window.__editor.ids(p), pageId)) {
      await page.evaluate((x) => window.__editor.select(x), part);
      await page.waitForFunction((x) => window.__editor.state().selection === x && window.__editor.live().frame, part);
      const { frame, inside, groups } = await page.evaluate(({ p, x }) => {
        const el = window.__editor.element(p, x)!;
        // The outline of a group in a drawing is whatever is in it, so it changes with the part.
        const around: string[] = [];
        for (let g = el.parentElement?.closest('g[data-vb-id]'); g; g = g.parentElement?.closest('g[data-vb-id]')) around.push(g.getAttribute('data-vb-id')!);
        return { frame: window.__editor.live().frame!, inside: Array.from(el.querySelectorAll('[data-vb-id]')).map((e) => e.getAttribute('data-vb-id')!), groups: around };
      }, { p: pageId, x: part });
      // Towards the middle of the page, by whole screen pixels.
      const by = { x: frame.cx < 540 ? 19 : -19, y: frame.cy < 675 ? 13 : -13 };
      // Held at the middle of the part, or of the piece of it that is still on the page.
      const own = before[part]!;
      const hold = (c: number, from: number, size: number, end: number) => (c > 4 && c < end - 4 ? c : (Math.max(0, from) + Math.min(end, from + size)) / 2);
      const grab = { x: at.x + hold(frame.cx, own[0], own[2], 1080) * at.scale, y: at.y + hold(frame.cy, own[1], own[3], 1350) * at.scale };
      // Without snapping.
      await page.keyboard.down(mod);
      await drag(page, grab, by, 3);
      await page.keyboard.up(mod);
      count++;
      const now = await boxes(page, pageId);
      const [dx, dy] = [by.x / at.scale, by.y / at.scale];
      const moved = new Set([part, ...inside]);
      const want = Object.fromEntries(Object.entries(before).map(([k, b]) => [k, moved.has(k) ? [b[0] + dx, b[1] + dy, b[2], b[3]] : b])) as typeof before;
      const bad = changes(want, now).filter((c) => !groups.includes(c.split(' ')[0]!));
      if (bad.length) wrong.push(`${part}: wanted ${bad.slice(0, 3).join('; ')}`);
      before = now;
    }
    await saved(page);
    const told = await notices(page);
    const times = await page.evaluate(() => [...window.__editor.stepTimes].sort((a, b) => a - b));
    // Every drag is one step back, down to the first look.
    await page.keyboard.press('Escape');
    for (let i = 0; i < count; i++) await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await saved(page); // versions from long ago come from the server
    const undone = changes(first, await boxes(page, pageId), 0.1);
    for (let i = 0; i < count; i++) await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await saved(page);
    await openPost(page, id);
    const lost = changes(before, await boxes(page, pageId));
    const slow = times[Math.floor((times.length - 1) * 0.99)] ?? 0;
    console.log(`${source.name}: ${count} parts dragged, ${wrong.length} wrong, ${undone.length} not undone, ${lost.length} different after reload; 99% of steps under ${slow.toFixed(1)} ms`);
    expect.soft(wrong, 'landed wrong').toEqual([]);
    expect.soft(undone, 'undo').toEqual([]);
    expect.soft(lost, 'after a reload').toEqual([]);
    expect.soft(told).toEqual([]);
    expect.soft(slow, 'one step of a drag').toBeLessThan(16);
  });
}
