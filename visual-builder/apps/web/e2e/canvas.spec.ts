import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { FileStore } from '@vb/store';
import sample from './fixtures/sample-design.json' with { type: 'json' };
import { makePng } from './png.ts';

const WORKSPACE = '.tmp-e2e-workspace';
const frame = (page: Page) => page.frameLocator('[data-testid="canvas-frame"]');

/** A project holding the sample design, with its photo a1 seeded the way an upload would store it. */
async function seedProject(request: APIRequestContext, name: string) {
  const res = await request.post('/api/projects', { data: { name, format: 'carousel', design: sample } });
  expect(res.status()).toBe(201);
  const meta = (await res.json()) as { id: string };
  const png = makePng(800, 400, (x, y) => [180 + (x % 60), 160 + (y % 80), 120]);
  const asset = await new FileStore(WORKSPACE).saveAsset(meta.id, { original: png, preview: png, ext: 'png' }, { mime: 'image/png', width: 800, height: 400, brightness: 0.8 });
  expect(asset.id).toBe('a1');
  return meta;
}

async function open(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Project' }).click();
  await page.getByRole('option', { name }).click();
}

test('canvas shows the sample design and undo restores a change', async ({ page, request }) => {
  const name = `Canvas ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);

  const f = frame(page);
  await expect(f.getByText('all your doors')).toBeVisible();
  await expect(f.locator('[data-vb-id="n6"] svg')).toBeVisible();          // icon from the set
  await expect(f.locator('[data-vb-item="i20"]')).toBeVisible();            // timeline block item
  await expect(f.locator('[data-vb-missing-icon]')).toHaveCount(0);
  await expect(f.locator('[data-vb-block-error]')).toHaveCount(0);
  const loaded = await page.getByTestId('canvas-frame').evaluate((el) => {
    const img = (el as HTMLIFrameElement).contentDocument!.querySelector('[data-vb-id="n4"] img') as HTMLImageElement;
    return img.complete && img.naturalWidth === 800;
  });
  expect(loaded).toBe(true);

  const undo = page.getByRole('button', { name: 'Undo' });
  const redo = page.getByRole('button', { name: 'Redo' });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  const res = await request.post(`/api/projects/${meta.id}/ops`, {
    data: { baseVersion: 1, author: 'user', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'Changed' }] }] },
  });
  expect(res.status()).toBe(200);
  await page.reload();
  await expect(frame(page).getByText('Changed')).toBeVisible();

  await undo.click();
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await expect(redo).toBeEnabled();
  await redo.click();
  await expect(frame(page).getByText('Changed')).toBeVisible();
});

test('page strip switches pages', async ({ page, request }) => {
  const name = `Strip ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  const strip = page.getByRole('navigation', { name: 'Pages' });
  await expect(strip.getByRole('button')).toHaveCount(2);
  await expect(strip.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
  await strip.getByRole('button', { name: 'Page 2' }).click();
  await expect(frame(page).getByText('one door')).toBeVisible();
  await expect(frame(page).locator('[data-vb-bg="1"]')).toHaveCount(1);     // the photo background layer
  await expect(strip.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
});

test('canvas stays hidden until its fonts have loaded', async ({ page, request }) => {
  const name = `Fonts ${Date.now()}`;
  await seedProject(request, name);
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/files/fonts/**', async (route) => { await gate; await route.continue(); });
  await open(page, name);
  const iframe = page.getByTestId('canvas-frame');
  await expect(iframe).toBeAttached();
  await page.waitForTimeout(300);
  await expect(iframe).toHaveCSS('visibility', 'hidden');
  release();
  await expect(iframe).toHaveCSS('visibility', 'visible');
  const ok = await iframe.evaluate((el) => (el as HTMLIFrameElement).contentDocument!.fonts.check("700 72px 'Outfit'"));
  expect(ok).toBe(true);
});
