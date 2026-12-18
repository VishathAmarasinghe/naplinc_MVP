import { expect, test } from '@playwright/test';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

test('S19: add 5th and 6th steps, switch to cards, edit a chart value; 7th add is disabled and the server refuses it', async ({ page, request }) => {
  const name = `Blocks ${Date.now()}`;
  const meta = await seedProject(request, name);
  const chart = {
    id: 'n50', type: 'block', block: 'barChart', design: 'vertical', name: 'Chart',
    data: { items: [{ id: 'i50', label: 'Before', value: 10 }, { id: 'i51', label: 'After', value: 20 }], unit: '%', caption: null },
  };
  const ins = await request.post(`/api/projects/${meta.id}/ops`, { data: { baseVersion: 1, author: 'user', ops: [{ op: 'insert', parentId: 'n1', afterId: 'n3', node: chart }] } });
  expect(ins.status()).toBe(200);
  await open(page, name);
  const f = frame(page);
  await expect(f.getByText('all your doors')).toBeVisible();

  await clickPart(page, '[data-vb-id="n3"]');
  await expect(selection(page)).toHaveText('n3');
  const block = page.getByRole('region', { name: 'Block' });
  const add = block.getByRole('button', { name: 'Add item to items' });
  for (let v = 3; v <= 6; v++) {
    await add.click();
    await expect(page.getByText(`version ${v}`)).toBeVisible();
  }
  await expect(f.locator('[data-vb-id="n3"] [data-vb-item]')).toHaveCount(6);
  await expect(add).toBeDisabled();
  await expect(block.getByText('At most 6 items')).toBeVisible();

  const res = await request.post(`/api/projects/${meta.id}/ops`, {
    data: { baseVersion: 6, author: 'user', ops: [{ op: 'blockItem', id: 'n3', path: 'items', action: 'add', item: { title: 'x', text: 'y', icon: 'tabler:circle' } }] },
  });
  expect(res.status()).toBe(400);
  expect(JSON.stringify(await res.json())).toContain('items: at most 6');

  await block.getByRole('combobox', { name: 'Design' }).click();
  await page.getByRole('option', { name: 'cards' }).click();
  await expect(page.getByText('version 7')).toBeVisible();
  await expect(f.locator('[data-vb-id="n3"]')).toHaveAttribute('data-design', 'cards');

  // Edit a chart value: bars follow the numbers.
  await clickPart(page, '[data-vb-id="n50"]');
  await expect(selection(page)).toHaveText('n50');
  const value = page.getByRole('region', { name: 'Block' }).getByRole('listitem', { name: 'Item 2' }).getByRole('textbox', { name: 'Value' });
  await value.fill('40');
  await value.press('Enter');
  await expect(page.getByText('version 8')).toBeVisible();
  const heights = await f.locator('[data-vb-id="n50"]').evaluate((el) =>
    ['i50', 'i51'].map((id) => {
      const bars = Array.from(el.querySelectorAll(`[data-vb-item="${id}"] div`)) as HTMLElement[];
      const bar = bars.find((b) => b.style.borderRadius.startsWith('8px 8px'))!;
      return bar.getBoundingClientRect().height;
    }));
  expect(heights[0]! / heights[1]!).toBeCloseTo(10 / 40, 2);
});

test('Delete on a block item removes it, but never below the list minimum', async ({ page, request }) => {
  const name = `Item delete ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n3"]');
  await page.getByRole('region', { name: 'Block' }).getByRole('button', { name: 'Add item to items' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  await clickPart(page, '[data-vb-item="i21"]', { double: true });
  await expect(selection(page)).toHaveText('n3/i21');
  await page.keyboard.press('Delete');
  await expect(page.getByText('version 3')).toBeVisible();
  await clickPart(page, '[data-vb-item="i20"]');
  await clickPart(page, '[data-vb-item="i20"]', { double: true });
  await page.keyboard.press('Delete'); // two left: the minimum
  await page.waitForTimeout(300);
  const items = (await (await request.get(`/api/projects/${meta.id}`)).json()).design.pages[0].root.children[1].data.items;
  expect(items.map((i: { id: string }) => i.id)).toEqual(['i20', 'i22']);
});
