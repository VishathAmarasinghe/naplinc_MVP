import { expect, test } from '@playwright/test';
import { boxes, copyOf, drag, openCarousel, openSlide, saved } from './kit';

/** Pictures, icons and free parts, which the carousels made so far do not have: placed in a row, by CSS and freely; also flipped and turned. */
test('pictures, icons and free parts move and stretch', async ({ page, request }) => {
  const id = await copyOf(request, 'Template winding-road-map');
  const png = await (await request.get(`/api/projects/${id}/cover`)).body();
  const asset = await (await request.post(`/api/projects/${id}/assets`, { multipart: { file: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: png } } })).json() as { id?: string; asset?: { id: string } };
  const a = asset.id ?? asset.asset!.id;
  const { design, meta } = await (await request.get(`/api/projects/${id}`)).json() as { design: { pages: { id: string; root: { id: string } }[] }; meta: { head: number } };
  const image = { type: 'image', asset: a, frame: { w: 260, h: 200, shape: 'rounded' }, focus: { x: 0.5, y: 0.4 }, zoom: 1.2 };
  const home = { parentId: design.pages[0]!.root.id, afterId: null };
  const nodes = [
    { id: 'nt1', ...image, position: { x: 120, y: 860, w: 260, z: 1, home } },
    { id: 'nt2', tag: 'div', style: { position: 'absolute', left: '420px', top: '560px', display: 'flex', gap: '20px', transform: 'rotate(8deg)' }, children: [{ id: 'nt3', ...image, flip: true }, { id: 'nt4', type: 'icon', icon: 'tabler:key', size: 96, color: '$accent' }] },
    { id: 'nt5', type: 'icon', icon: 'tabler:key', size: 120, color: '$accent', position: { x: 700, y: 900, w: 120, z: 1, home } },
    { id: 'nt6', tag: 'p', runs: [{ text: 'Turned words' }], style: { 'font-size': '48px', transform: 'rotate(-12deg)' }, position: { x: 420, y: 1000, w: 330, z: 1, home } },
  ];
  const res = await request.post(`/api/projects/${id}/ops`, { data: { baseVersion: meta.head, author: 'user', ops: nodes.map((node) => ({ op: 'insert', parentId: design.pages[0]!.root.id, node })) } });
  expect(res.status(), await res.text()).toBe(200);
  const [p] = await openCarousel(page, id) as [string];
  const at = await openSlide(page, p);
  const live = () => page.evaluate(() => window.__carousel.live().frame!);
  for (const part of ['nt1', 'nt2', 'nt3', 'nt4', 'nt5', 'nt6']) {
    await page.evaluate((x) => window.__carousel.select(x), part);
    await page.waitForTimeout(80);
    const f = await live();
    await page.keyboard.down('Meta');
    await drag(page, { x: at.x + f.cx * at.scale, y: at.y + f.cy * at.scale }, { x: 26, y: -21 });
    await page.keyboard.up('Meta');
    const g = await live();
    expect([g.cx - f.cx, g.cy - f.cy, g.w - f.w, g.h - f.h].map((v) => Math.round(v)), `move ${part}`).toEqual([26 / at.scale, -21 / at.scale, 0, 0].map((v) => Math.round(v)));
    for (const which of ['1,0', '0,1', '1,1']) {
      const h = page.locator(`[data-handle="${which}"]`);
      if (!(await h.count())) continue;
      const [b, was] = [(await h.boundingBox())!, await live()];
      await page.keyboard.down('Meta');
      await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: 24, y: 18 });
      await page.keyboard.up('Meta');
      const now = await live();
      const [hx, hy] = which.split(',').map(Number) as [number, number];
      const corner = (q: typeof f) => { const r = (q.angle * Math.PI) / 180; const [u, v] = [(-hx * q.w) / 2, ((hy ? -hy : -1) * q.h) / 2]; return [q.cx + u * Math.cos(r) - v * Math.sin(r), q.cy + u * Math.sin(r) + v * Math.cos(r)] as const; };
      const [c, d] = [corner(was), corner(now)];
      expect(Math.hypot(c[0] - d[0], c[1] - d[1]), `${part} ${which}: the other side stays`).toBeLessThan(1);
      if (hx) expect(now.w, `${part} ${which}`).toBeGreaterThan(was.w + 5);
      if (hx && hy) expect(now.w / now.h).toBeCloseTo(was.w / was.h, 1);
      if (part === 'nt1' && which === '1,0') expect(now.h).toBeCloseTo(was.h, 0);
    }
  }
  const seen = await boxes(page, p);
  await saved(page);
  expect(await page.evaluate(() => window.__carousel.state().notices)).toEqual([]);
  await openCarousel(page, id);
  const now = await boxes(page, p);
  for (const [k, v] of Object.entries(seen)) for (const [i, x] of v.entries()) expect(Math.abs(x - now[k]![i]!), `${k} after reload`).toBeLessThan(1);
});
