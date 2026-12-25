import { expect, test } from '@playwright/test';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

test('S22: valid change applies; invalid JSON rejected with message; unknown style rejected; design unchanged', async ({ page, request }) => {
  const name = `Debug ${Date.now()}`;
  const meta = await seedProject(request, name);
  const saved = async () => (await (await request.get(`/api/projects/${meta.id}`)).json()).design;
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');

  const debug = page.getByRole('region', { name: 'Debug' });
  await debug.getByRole('button', { name: 'Debug' }).click();
  const editor = debug.getByRole('textbox', { name: 'Selected node JSON' });
  const node = JSON.parse(await editor.inputValue());
  expect(node).toMatchObject({ id: 'n2', name: 'Headline' });

  // A valid change: rename the part.
  await editor.fill(JSON.stringify({ ...node, name: 'Title' }, null, 2));
  await debug.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  expect((await saved()).pages[0].root.children[0].name).toBe('Title');
  const v2 = await saved();

  // Invalid JSON: a line-numbered message and no request.
  let posts = 0;
  page.on('request', (r) => r.method() === 'POST' && r.url().includes('/ops') && posts++);
  await editor.fill('{\n  "id": "n2",\n  "name": "Oops",\n}');
  await debug.getByRole('button', { name: 'Apply' }).click();
  await expect(debug.getByRole('alert')).toHaveText('Line 4: Unexpected token }');
  expect(posts).toBe(0);

  // A style the allowlist refuses: the reason is shown, nothing is sent, design unchanged.
  const current = JSON.parse(JSON.stringify(v2.pages[0].root.children[0]));
  current.style = { ...current.style, filter: 'blur(4px)' };
  await editor.fill(JSON.stringify(current, null, 2));
  await debug.getByRole('button', { name: 'Apply' }).click();
  await expect(debug.getByRole('alert')).toContainText('filter');
  await expect(debug.getByRole('alert')).toContainText('not allowed');
  expect(posts).toBe(0);
  expect(await saved()).toEqual(v2);
  await expect(page.getByText('version 2')).toBeVisible();
});

test('the other Debug tabs: page JSON applies root and background together; HTML, last operation and timing show', async ({ page, request }) => {
  const name = `Debug tabs ${Date.now()}`;
  const meta = await seedProject(request, name);
  await open(page, name);
  await expect(frame(page).getByText('all your doors')).toBeVisible();
  const debug = page.getByRole('region', { name: 'Debug' });
  await debug.getByRole('button', { name: 'Debug' }).click();

  await debug.getByRole('tab', { name: 'Page' }).click();
  const pageJson = debug.getByRole('textbox', { name: 'Page JSON' });
  const value = JSON.parse(await pageJson.inputValue());
  value.background = [{ type: 'solid', color: '#102030' }];
  value.root.name = 'Cover';
  await pageJson.fill(JSON.stringify(value, null, 2));
  await debug.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('version 2')).toBeVisible();
  const d = (await (await request.get(`/api/projects/${meta.id}`)).json()).design;
  expect(d.pages[0].background).toEqual([{ type: 'solid', color: '#102030' }]);
  expect(d.pages[0].root.name).toBe('Cover');

  await debug.getByRole('tab', { name: 'HTML' }).click();
  await expect(debug.getByRole('textbox', { name: 'Page HTML' })).toHaveValue(/data-vb-page="p1"/);
  await debug.getByRole('tab', { name: 'Last operation' }).click();
  await expect(debug.getByRole('textbox', { name: 'Last operation' })).toHaveValue(/setBackground/);
  await debug.getByRole('tab', { name: 'Timing' }).click();
  await expect(debug.getByTestId('timing')).toHaveText(/Edit to checks: \d+ ms/);
});
