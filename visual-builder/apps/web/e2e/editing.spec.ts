import { expect, test } from '@playwright/test';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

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
  expect(n2.runs).toEqual([{ text: 'One key opens' }, { text: 'all your doors ', mark: 'accent' }, { text: 'today', mark: 'primary' }]);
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
