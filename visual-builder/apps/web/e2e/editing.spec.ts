import { expect, test } from '@playwright/test';
import { clickPart, frame, open, partPoint, seedProject, selection } from './helpers.ts';

test('click selects the named group, double-click goes inside, Escape clears, Delete removes', async ({ page, request }) => {
  const name = `Select ${Date.now()}`;
  await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');
  await expect(page.getByTestId('selection-box')).toContainText('Headline');

  await clickPart(page, '[data-vb-id="n9"]');
  await expect(selection(page)).toHaveText('n5');
  await clickPart(page, '[data-vb-id="n9"]', { double: true });
  await expect(selection(page)).toHaveText('n9');
  await page.getByRole('button', { name: 'Select parent' }).click();
  await expect(selection(page)).toHaveText('n5');

  await clickPart(page, '[data-vb-item="i21"]');
  await clickPart(page, '[data-vb-item="i21"]', { double: true });
  await expect(selection(page)).toHaveText('n3/i21');

  await page.keyboard.press('Escape');
  await expect(selection(page)).toHaveText('');

  await clickPart(page, '[data-vb-id="n10"]');
  await expect(selection(page)).toHaveText('n10');
  await page.keyboard.press('Delete');
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCount(0);
  await expect(page.getByText('version 2')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(frame(page).locator('[data-vb-id="n10"]')).toHaveCount(1);
});

test('double-click a selected title to type; Enter saves and locks the runs; Escape cancels', async ({ page, request }) => {
  const name = `Text ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();

  await clickPart(page, '[data-vb-id="n2"]');
  await clickPart(page, '[data-vb-id="n2"]', { double: true, fx: 0.98 });
  await expect(page.getByTestId('editing')).toHaveText('n2');
  await expect(page.getByRole('toolbar', { name: 'Text' })).toBeVisible();
  const h1 = frame(page).locator('[data-vb-id="n2"]');
  await expect(h1).toHaveAttribute('contenteditable', 'true');
  await h1.press('End');
  await h1.pressSequentially(' today');
  // Highlight the last word through the bar: select it in the frame first.
  await h1.evaluate((el) => {
    const doc = el.ownerDocument;
    const walker = doc.createTreeWalker(el, 4);
    let last: Node | null = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) last = n;
    const t = last as Text;
    const i = t.data.lastIndexOf('today');
    const r = doc.createRange();
    r.setStart(t, i);
    r.setEnd(t, i + 5);
    doc.getSelection()!.removeAllRanges();
    doc.getSelection()!.addRange(r);
  });
  await page.getByRole('button', { name: 'Highlight box' }).click();
  await h1.press('Enter');
  await expect(page.getByTestId('editing')).toHaveText('');
  await expect(page.getByText('version 2')).toBeVisible();
  const saved = await (await request.get(`/api/projects/${meta.id}`)).json();
  const n2 = saved.design.pages[0].root.children[0];
  expect(n2.runs).toEqual([{ text: 'One key opens ' }, { text: 'all your doors ', mark: 'accent' }, { text: 'today', mark: 'primary' }]);
  expect(n2.locked).toContain('runs');
  await expect(frame(page).locator('[data-vb-id="n2"] [data-mark="primary"]')).toHaveText('today');

  // Escape drops the typing.
  await clickPart(page, '[data-vb-id="n2"]');
  await clickPart(page, '[data-vb-id="n2"]', { double: true, fx: 0.5 });
  await expect(page.getByTestId('editing')).toHaveText('n2');
  await h1.pressSequentially('zzz');
  await h1.press('Escape');
  await expect(page.getByTestId('editing')).toHaveText('');
  await expect(frame(page).getByText('zzz')).toHaveCount(0);
  await expect(page.getByText('version 2')).toBeVisible();
});

test('drag reorders a laid-out part; arrow keys move it one step', async ({ page, request }) => {
  const name = `Reorder ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const order = async () => (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children.map((c: { id: string }) => c.id);

  await clickPart(page, '[data-vb-id="n4"]');
  await expect(selection(page)).toHaveText('n4');
  const from = await partPoint(page, '[data-vb-id="n4"]');
  const to = await partPoint(page, '[data-vb-id="n2"]', { fy: 0.2 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 10, { steps: 2 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await expect(page.getByTestId('drop-indicator')).toBeVisible();
  await page.mouse.up();
  await expect(page.getByText('version 2')).toBeVisible();
  expect(await order()).toEqual(['n4', 'n2', 'n3', 'n5', 'n7', 'n10']);
  await expect(selection(page)).toHaveText('n4');

  await page.keyboard.press('ArrowDown');
  await expect(page.getByText('version 3')).toBeVisible();
  expect(await order()).toEqual(['n2', 'n4', 'n3', 'n5', 'n7', 'n10']);
});

test('free move, drag with snapping and clamping, width handle, back to layout', async ({ page, request }) => {
  const name = `Free ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const node = async (id: string) => {
    const d = (await (await request.get(`/api/projects/${meta.id}`)).json()).design;
    const all: Record<string, unknown>[] = [];
    const walk = (n: Record<string, unknown>) => { all.push(n); ((n.children as Record<string, unknown>[]) ?? []).forEach(walk); };
    walk(d.pages[0].root);
    return all.find((n) => n.id === id) as { position?: { x: number; y: number; w: number; z: number } };
  };

  await clickPart(page, '[data-vb-id="n5"]');
  await page.getByRole('button', { name: 'Free move' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  const freed = await node('n5');
  expect(freed.position!.z).toBe(1);
  expect(freed.position!.x).toBe(64); // stays where it was: 64 - 40 nudge = 24 on screen
  await expect(frame(page).locator('[data-vb-id="n5"]')).toHaveCSS('position', 'absolute');
  await expect(page.getByTestId('width-handle')).toBeVisible();

  // Drag far off the right edge: clamped so 40px stay on the page.
  const from = await partPoint(page, '[data-vb-id="n5"]', { fx: 0.1 });
  const box = (await page.getByTestId('canvas-box').boundingBox())!;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y, { steps: 2 });
  await page.mouse.move(box.x + box.width + 300, from.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText('version 3')).toBeVisible();
  // n5 carries a move nudge of -40: on screen its left edge sits at 1040, so its position is 1080.
  expect((await node('n5')).position!.x).toBe(1080);
  expect(await frame(page).locator('[data-vb-id="n5"]').evaluate((el) => Math.round(el.getBoundingClientRect().left))).toBe(1040);

  // Width handle: drag the right edge near the right margin; it snaps to 1016.
  await page.getByRole('button', { name: 'Back to layout' }).click();
  await expect(page.getByText('version 4')).toBeVisible();
  expect((await node('n5')).position).toBeUndefined();
  await page.getByRole('button', { name: 'Free move' }).click();
  await expect(page.getByText('version 5')).toBeVisible();
  const before = (await node('n5')).position!;
  const box2 = (await page.getByTestId('canvas-box').boundingBox())!;
  const s = box2.width / 1080;
  const handle = (await page.getByTestId('width-handle').boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(box2.x + 1012 * s, handle.y + handle.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText('version 6')).toBeVisible();
  expect((await node('n5')).position!.w).toBe(1016 - (before.x - 40)); // right edge on screen at the 1016 margin
});

test('style panel: size steps, token colour, hex colour and font', async ({ page, request }) => {
  const name = `Style ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const style = async () => (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[0].style;

  await clickPart(page, '[data-vb-id="n2"]');
  const panel = page.getByRole('region', { name: 'Style' });
  await expect(panel.getByTestId('font-size')).toHaveText('72px');
  await panel.getByRole('button', { name: 'Larger text' }).click();
  await expect(panel.getByTestId('font-size')).toHaveText('96px');
  await expect(frame(page).locator('[data-vb-id="n2"]')).toHaveCSS('font-size', '96px');

  await panel.getByRole('button', { name: 'Colour accent2' }).click();
  await expect(page.getByText('version 3')).toBeVisible();
  expect((await style()).color).toBe('$accent2');

  await panel.getByRole('textbox', { name: 'Hex colour' }).fill('#12345g');
  await expect(panel.getByRole('button', { name: 'Set' })).toBeDisabled();
  await panel.getByRole('textbox', { name: 'Hex colour' }).fill('#123456');
  await panel.getByRole('button', { name: 'Set' }).click();
  await expect(frame(page).locator('[data-vb-id="n2"]')).toHaveCSS('color', 'rgb(18, 52, 86)');

  await panel.getByRole('combobox', { name: 'Font' }).click();
  await page.getByRole('option', { name: 'JetBrains Mono' }).click();
  await expect(page.getByText('version 5')).toBeVisible();
  expect((await style())['font-family']).toBe("'JetBrains Mono'");
});
