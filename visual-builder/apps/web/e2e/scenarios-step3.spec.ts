import { expect, test, type APIRequestContext } from '@playwright/test';
import freeMove from './fixtures/free-move.json' with { type: 'json' };
import titles from './fixtures/titles.json' with { type: 'json' };
import { clickPart, frame, open, partPoint, seedProject, selection } from './helpers.ts';

type AnyNode = { id: string; name?: string; runs?: { text: string }[]; locked?: string[]; position?: { x: number; y: number }; children?: AnyNode[] };
const design = async (request: APIRequestContext, id: string) => (await (await request.get(`/api/projects/${id}`)).json()).design;
const nodeIn = (root: AnyNode, id: string): AnyNode | undefined => (root.id === id ? root : (root.children ?? []).map((c) => nodeIn(c, id)).find(Boolean));

test.describe('step 3 scenarios', () => {
  // S13 theme.spec.ts · S14 image.spec.ts · S17 background.spec.ts · S18 icons.spec.ts · S19 blocks.spec.ts · S22 debug-json.spec.ts

  test('S10: doubling every title overflows; badge red; Auto-fit makes it green or offers split', async ({ page, request }) => {
    const name = `S10 ${Date.now()}`;
    const meta = await seedProject(request, name, titles);
    await open(page, name);
    const badge = page.getByTestId('check-badge');
    await expect(badge).toHaveAttribute('data-state', 'pass');
    await expect(badge).toHaveText(/All checks pass/);

    // The stress edit: every title twice as long.
    const root = (await design(request, meta.id)).pages[0].root as AnyNode;
    const ops = root.children!.filter((n) => n.name !== 'Body').map((n) => {
      const text = n.runs!.map((r) => r.text).join('');
      return { op: 'setRuns', id: n.id, runs: [{ text: `${text} ${text}` }] };
    });
    expect((await request.post(`/api/projects/${meta.id}/ops`, { data: { baseVersion: 1, author: 'user', ops } })).status()).toBe(200);
    await page.reload();
    await expect(badge).toHaveAttribute('data-state', 'error');
    await expect(badge).toContainText(/text is cut off by \d+px|past the bottom (edge|margin)/);
    const autoFit = badge.getByRole('button', { name: 'Auto-fit' });
    await expect(autoFit).toBeVisible();

    const fixed = page.getByTestId('check-badge').and(page.locator('[data-state="pass"]'));
    const split = page.getByText(/^No text size clears this/);
    // Each click clears the problem the badge names (SYSTEM-CHANGES §10); the next one then shows.
    for (let version = 3; version < 12; version++) {
      await autoFit.click();
      await expect(split.or(page.getByText(`version ${version}`))).toBeVisible();
      if (await split.isVisible()) break;
      await expect(badge.getByRole('button', { name: 'Fitting…' })).toHaveCount(0);
      if (await autoFit.count() === 0) break;
    }
    await expect(fixed.or(split)).toBeVisible();
    console.log(`S10 auto-fit outcome: ${(await fixed.isVisible()) ? 'fixed (green)' : 'split offered'}`);
    // Nothing went below 22px.
    const after = (await design(request, meta.id)).pages[0].root as AnyNode & { children: { style?: Record<string, string> }[] };
    for (const n of after.children) expect(parseFloat(n.style?.['font-size'] ?? '28')).toBeGreaterThanOrEqual(22);
  });

  test('S11 (hand part): rewrite a title inline -> runs locked in design.json', async ({ page, request }) => {
    const name = `S11 ${Date.now()}`;
    const meta = await seedProject(request, name, titles);
    await open(page, name);
    await expect(frame(page).getByText('Ship faster with fewer meetings')).toBeVisible();
    await clickPart(page, '[data-vb-id="n2"]');
    await expect(selection(page)).toHaveText('n2');
    await clickPart(page, '[data-vb-id="n2"]', { double: true, fx: 0.5 });
    await expect(page.getByTestId('editing')).toHaveText('n2');
    const title = frame(page).locator('[data-vb-id="n2"]');
    await title.evaluate((el) => {
      const doc = el.ownerDocument;
      const r = doc.createRange();
      r.selectNodeContents(el);
      doc.getSelection()!.removeAllRanges();
      doc.getSelection()!.addRange(r);
    });
    await title.pressSequentially('Meetings are optional');
    await title.press('Enter');
    await expect(page.getByText('version 2')).toBeVisible();

    const n2 = nodeIn((await design(request, meta.id)).pages[0].root, 'n2')!;
    expect(n2.runs!.map((r) => r.text).join('')).toBe('Meetings are optional');
    expect(n2.locked).toContain('runs');

    // The agent may not overwrite it: the change is refused as locked and the title stays.
    const res = await request.post(`/api/projects/${meta.id}/ops`, {
      data: { baseVersion: 2, author: 'agent', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'Punchier title' }] }] },
    });
    // An agent batch reports what it skipped and saves nothing.
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ version: 2, applied: [], entryId: null });
    expect(body.skipped[0]).toMatchObject({ reason: 'locked' });
    expect(nodeIn((await design(request, meta.id)).pages[0].root, 'n2')!.runs!.map((r) => r.text).join('')).toBe('Meetings are optional');
  });

  test('S12: free-move the key, reload, still there; spacer keeps layout; Back to layout restores the original order', async ({ page, request }) => {
    const name = `S12 ${Date.now()}`;
    const meta = await seedProject(request, name, freeMove);
    await open(page, name);
    await expect(frame(page).getByText('all your doors')).toBeVisible();
    const order = async () => ((await design(request, meta.id)).pages[0].root as AnyNode).children!.map((c) => c.id);
    const original = await order();
    const boxOf = (sel: string) => frame(page).locator(sel).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y) };
    });
    const underlineBefore = await boxOf('[data-vb-id="n7"]');

    await clickPart(page, '[data-vb-id="n5"]');
    await expect(selection(page)).toHaveText('n5');
    await page.getByRole('button', { name: 'Free move' }).click();
    await expect(page.getByText('version 2')).toBeVisible();

    // Drag it 200 page pixels up.
    const box = (await page.getByTestId('canvas-box').boundingBox())!;
    const s = box.width / 1080;
    const from = await partPoint(page, '[data-vb-id="n5"]', { fx: 0.3 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 10, { steps: 2 });
    await page.mouse.move(from.x, from.y - 200 * s, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByText('version 3')).toBeVisible();
    const moved = nodeIn((await design(request, meta.id)).pages[0].root, 'n5')!.position!;
    const keyAt = await boxOf('[data-vb-id="n5"]');

    // The spacer holds its place: the part after it has not moved.
    expect(await boxOf('[data-vb-id="n7"]')).toEqual(underlineBefore);
    await expect(frame(page).locator('[data-vb-spacer]')).toHaveCount(1);

    await page.reload();
    await expect(frame(page).getByText('all your doors')).toBeVisible();
    expect(nodeIn((await design(request, meta.id)).pages[0].root, 'n5')!.position).toEqual(moved);
    expect(await boxOf('[data-vb-id="n5"]')).toEqual(keyAt);

    await clickPart(page, '[data-vb-id="n5"]');
    await page.getByRole('button', { name: 'Back to layout' }).click();
    await expect(page.getByText('version 4')).toBeVisible();
    expect(await order()).toEqual(original);
    expect(nodeIn((await design(request, meta.id)).pages[0].root, 'n5')!.position).toBeUndefined();
    await expect(frame(page).locator('[data-vb-spacer]')).toHaveCount(0);
    expect(await boxOf('[data-vb-id="n7"]')).toEqual(underlineBefore);
  });
});
