import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

test('S14: upload rotated low-res photo, crop tight, change ratio and shape', async ({ page, request }) => {
  const name = `Image ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  // An 800×600 photo stored sideways (EXIF orientation 6).
  const rotated = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#7799BB' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  await page.getByLabel('Add image file').setInputFiles({ name: 'rotated-800x600.jpg', mimeType: 'image/jpeg', buffer: rotated });
  await expect(page.getByText('version 2')).toBeVisible();
  const bundle = await (await request.get(`/api/projects/${meta.id}`)).json();
  expect(bundle.assets.a2).toMatchObject({ width: 600, height: 800 });
  const added = bundle.design.pages[0].root.children.find((c: { asset?: string }) => c.asset === 'a2');
  expect(added).toBeTruthy();
  await expect(selection(page)).toHaveText(added.id);

  const panel = page.getByRole('region', { name: 'Image' });
  await panel.getByRole('slider', { name: 'Zoom' }).focus();
  await page.keyboard.press('End');
  await expect(page.getByText('version 3')).toBeVisible();
  await expect(panel.getByRole('status')).toContainText('May look blurry');

  await panel.getByRole('button', { name: '1:1' }).click();
  await expect(page.getByText('version 4')).toBeVisible();
  await panel.getByRole('combobox', { name: 'Shape' }).click();
  await page.getByRole('option', { name: 'oval' }).click();
  await expect(page.getByText('version 5')).toBeVisible();
  const el = frame(page).locator(`[data-vb-id="${added.id}"]`);
  await expect(el).toHaveCSS('border-radius', '50%');
  const box = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  expect(box[0]).toBe(box[1]);
  const saved = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children.find((c: { id: string }) => c.id === added.id);
  expect(saved.frame).toEqual({ w: 952, h: 952, shape: 'oval' });
  expect(saved.zoom).toBe(4);
});

test('unsupported and oversized uploads show a clear message and change nothing', async ({ page, request }) => {
  const name = `Bad upload ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(400)]);
  await page.getByLabel('Add image file').setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: heic });
  await expect(page.getByText('Unsupported image type: use PNG, JPEG or WebP')).toBeVisible();
  await page.getByLabel('Add image file').setInputFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(16 * 1024 * 1024) });
  await expect(page.getByText('Image is larger than 15 MB')).toBeVisible();
  const bundle = await (await request.get(`/api/projects/${meta.id}`)).json();
  expect(Object.keys(bundle.assets)).toEqual(['a1']);
  expect(bundle.design.version).toBe(1);
});

test('switching page during zoom drag sends no op', async ({ page, request }) => {
  const name = `Zoom drag ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n4"]');
  await expect(selection(page)).toHaveText('n4');
  const opsCalls: string[] = [];
  page.on('request', (r) => r.url().includes('/ops') && r.method() === 'POST' && opsCalls.push(r.url()));

  const thumb = page.getByRole('region', { name: 'Image' }).locator('[data-slot="slider-thumb"]').first();
  const t = (await thumb.boundingBox())!;
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
  await page.mouse.down();
  await page.mouse.move(t.x + 60, t.y + t.height / 2, { steps: 4 });
  await page.evaluate(() => (document.querySelector('nav[aria-label="Pages"] button:nth-of-type(2)') as HTMLButtonElement).click());
  await page.mouse.move(t.x + 120, t.y + t.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  await page.waitForTimeout(500);
  expect(opsCalls).toEqual([]);
  expect((await (await request.get(`/api/projects/${meta.id}`)).json()).design.version).toBe(1);
});

test('double-click a selected image, drag to reposition the picture', async ({ page, request }) => {
  const name = `Reposition ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n4"]');
  await clickPart(page, '[data-vb-id="n4"]', { double: true });
  await expect(page.getByTestId('selection-box')).toContainText('Drag to reposition');
  const box = (await page.getByTestId('canvas-box').boundingBox())!;
  const s = box.width / 1080;
  const { x, y } = await (async () => { const r = (await frame(page).locator('[data-vb-id="n4"]').boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100 * s, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText('version 2')).toBeVisible();
  const n4 = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[2];
  expect(n4.focus.x).toBeGreaterThan(0.5);
  expect(n4.focus.y).toBe(0.4);
  expect(n4.position).toBeUndefined();
});
