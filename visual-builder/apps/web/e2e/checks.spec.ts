import { expect, test, type Page } from '@playwright/test';
import { measurePage } from '../../../packages/measure/src/dom/index.ts';
import { choose, openPost, pageAt, postOf } from './kit.ts';
import { frame, open, seedProject } from './helpers.ts';

/** Runs measurePage from the parent page against the canvas frame's document (the frame itself runs no scripts). */
const measureCanvas = (page: Page, pageId: string) =>
  page.evaluate(([src, id]) => {
    const doc = (document.querySelector('[data-testid="canvas-frame"]') as HTMLIFrameElement).contentDocument!;
    // eslint-disable-next-line no-new-func
    return new Function(`return (${src})`)()(id, doc);
  }, [measurePage.toString(), pageId] as const);

test('measurePage in the browser reports the sample design with fontsReady true', async ({ page, request }) => {
  const name = `Measure ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const m = await measureCanvas(page, 'p1');
  expect(m).toMatchObject({ pageId: 'p1', w: 1080, h: 1350, fontsReady: true });
  const byId = Object.fromEntries(m.nodes.filter((n: { itemId?: string }) => !n.itemId).map((n: { id: string }) => [n.id, n]));
  expect(byId.n1).toMatchObject({ kind: 'element', box: { x: 0, y: 0, w: 1080, h: 1350 } });
  expect(byId.n1.parentId).toBeUndefined();
  expect(byId.n2).toMatchObject({ kind: 'text', parentId: 'n1', free: false, clipped: { x: 0, y: 0 } });
  expect(byId.n2.fontSizePx).toBeGreaterThanOrEqual(56);
  expect(byId.n2.color).toMatch(/^#[0-9A-F]{6}$/);
  expect(byId.n3).toMatchObject({ kind: 'block' });
  expect(m.nodes.filter((n: { kind: string }) => n.kind === 'blockItem').map((n: { itemId: string }) => n.itemId)).toEqual(['i20', 'i21']);
  expect(byId.n6).toMatchObject({ kind: 'icon' });
  // The sample nudges its Key part 40px left (move x −40): the badge names it with exact pixels.
  await expect(page.getByTestId('check-badge')).toContainText('Key is 40px past the left margin');
});

test('edit to redraw with checks under 300 ms', async ({ page, request }) => {
  const name = `Timing ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const badge = page.getByTestId('check-badge');
  await expect(badge).toHaveAttribute('data-ms', /\d+/);
  const before = Number(await badge.getAttribute('data-ms'));
  // Select the headline and make it larger: one commit, one redraw, one checks run.
  const box = (await frame(page).locator('[data-vb-id="n2"]').boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 20);
  await page.getByRole('region', { name: 'Style' }).getByRole('button', { name: 'Larger text' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  await expect.poll(async () => Number(await badge.getAttribute('data-ms'))).not.toBe(before);
  const ms = Number(await badge.getAttribute('data-ms'));
  expect(ms).toBeLessThan(300);
});

test('a cut-off headline turns the badge red with Auto-fit, which shrinks it until it fits', async ({ page, request }) => {
  const name = `Autofit ${Date.now()}`;
  const meta = await seedProject(request, name);
  // A fixed-height headline box that cannot hold its text at 120px.
  const ops = [
    { op: 'set', id: 'n2', path: 'style.font-size', value: '120px' },
    { op: 'set', id: 'n2', path: 'style.height', value: '300px' },
    { op: 'set', id: 'n2', path: 'style.overflow', value: 'hidden' },
  ];
  expect((await request.post(`/api/projects/${meta.id}/ops`, { data: { baseVersion: 1, author: 'user', ops } })).status()).toBe(200);
  await open(page, name);
  const badge = page.getByTestId('check-badge');
  await expect(badge).toHaveAttribute('data-state', 'error');
  await expect(badge).toContainText(/text is cut off by \d+px/);
  await badge.getByRole('button', { name: 'Auto-fit' }).click();
  await expect(page.getByText('version 3')).toBeVisible();
  // Only the sample's own nudged Key part is left.
  await expect(badge).toContainText('Key is 40px past the left margin');
  await expect(badge).not.toContainText('cut off');
  const saved = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[0];
  const size = parseFloat(saved.style['font-size']);
  expect(size).toBeLessThan(120);
  expect(size).toBeGreaterThanOrEqual(22);
});

test('a long unbroken word in the headline turns the badge red as soon as it is saved, with Auto-fit', async ({ page, request }) => {
  const name = `Long word ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  const badge = page.getByTestId('check-badge');
  await expect(badge).toContainText('Key is 40px past the left margin');
  const word = 'Supercalifragilisticexpialidociously';
  const res = await request.post(`/api/projects/${meta.id}/ops`, { data: { baseVersion: 1, author: 'user', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: word }] }] } });
  expect(res.status()).toBe(200);
  await page.reload();
  await expect(badge).toHaveAttribute('data-state', 'error');
  await expect(badge).toContainText(/(Headline|Page) (text is cut off by \d+px|is \d+px past the right (edge|margin))/);
  await expect(badge.getByRole('button', { name: 'Auto-fit' })).toBeVisible();
});

test('a free part moved off the edge is named, with no Auto-fit or page cut-off message', async ({ page, request }) => {
  const name = `Free edge ${Date.now()}`;
  const meta = await seedProject(request, name);
  // Free the full-width caption and push it 185px past the right edge (as a hand drag can).
  const ops = [
    { op: 'free', id: 'n10', position: { x: 64, y: 1225, w: 952, z: 1 }, spacer: { w: 952, h: 38 }, inherited: {} },
    { op: 'set', id: 'n10', path: 'position.x', value: 313 },
  ];
  expect((await request.post(`/api/projects/${meta.id}/ops`, { data: { baseVersion: 1, author: 'user', ops } })).status()).toBe(200);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const badge = page.getByTestId('check-badge');
  await expect(badge).toContainText(/is 185px past the right edge/);
  await expect(badge).not.toContainText('cut off');
  await expect(badge.getByRole('button', { name: 'Auto-fit' })).toHaveCount(0);
});

test('the post keeps its place and size when a problem appears', async ({ page, request }) => {
  const id = await postOf(request, 'rail-timeline');
  const [p] = (await openPost(page, id)) as [string];
  const badge = page.getByTestId('check-badge');
  await expect(badge).toHaveAttribute('data-state', 'pass');
  const at = await pageAt(page);
  await choose(page, [(await page.evaluate((x) => window.__editor.ids(x), p))[0]!]);
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowLeft');
  await expect(badge).toHaveAttribute('data-state', 'error');
  expect(await pageAt(page)).toEqual(at);
});

test('"Fix in chat" on a problem sends its check id, so the agent knows which one is meant', async ({ page, request }) => {
  const name = `Fix in chat ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  const badge = page.getByTestId('check-badge');
  await expect(badge).toContainText('Key is 40px past the left margin');
  let body: { message: string; problems?: string[] } | null = null;
  await page.route('**/api/chat', async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"type":"done"}\n\n' });
  });
  await badge.getByRole('button', { name: 'Fix in chat' }).click();
  await expect.poll(() => body).toMatchObject({ message: 'Fix this problem: Key is 40px past the left margin', problems: ['margin:p1:n5'] });
});
