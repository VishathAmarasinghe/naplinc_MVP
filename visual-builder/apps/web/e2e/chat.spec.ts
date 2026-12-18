import { expect, test } from '@playwright/test';
import { clickPart, frame, open, seedProject, selection } from './helpers.ts';

// The e2e server runs with VB_FAKE_MODEL=apps/web/e2e/fixtures/fake-edit.json: one scripted chat turn
// (read_design, apply_edit n2 font-weight 900, screenshot p1, reply). Both tests share that one run.
test.describe.configure({ mode: 'serial' });
const name = `Chat ${Date.now()}`;

test('chat e2e with fake model: select headline, "make this bolder", steps show "Reading the design" and "Applying 1 change", change card lists the op; Undo reverts', async ({ page, request }) => {
  await seedProject(request, name);
  await open(page, name);
  const headline = frame(page).locator('[data-vb-id="n2"]');
  const before = await headline.evaluate((e) => getComputedStyle(e).fontWeight);
  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');

  const chat = page.getByTestId('chat-panel');
  await chat.getByRole('textbox', { name: 'Message' }).fill('make this bolder');
  await chat.getByRole('button', { name: 'Send' }).click();

  await expect(chat.getByText('make this bolder')).toBeVisible();
  const steps = chat.getByTestId('step-list');
  await expect(steps.getByText('Reading the design')).toBeVisible();
  await expect(steps.getByText('Applying 1 change')).toBeVisible();
  await expect(steps.getByText('Looking at page 1')).toBeVisible();
  await expect(steps.getByText('Checking the headline first.')).toBeVisible();
  await expect(chat.getByText('Made the headline bolder.')).toBeVisible();

  const card = chat.getByTestId('change-card');
  await expect(card).toContainText('Bolder headline');
  await expect(card).toContainText("Set Headline font-weight to 900");
  await expect(headline).toHaveCSS('font-weight', '900');

  await card.getByRole('button', { name: 'Undo' }).click();
  await expect(headline).toHaveCSS('font-weight', before);
  await expect(card).toContainText('Undone');

  // The chat log survives a reload.
  await page.reload();
  await expect(page.getByTestId('chat-panel').getByText('Made the headline bolder.')).toBeVisible();
});

test('Debug run tab shows one trace row per chat_agent step with cost, and the screenshot thumbnail', async ({ page }) => {
  await open(page, name);
  await page.getByRole('button', { name: 'Debug' }).click();
  await page.getByRole('tab', { name: 'Run' }).click();
  const tab = page.getByTestId('run-tab');
  const rows = tab.getByTestId('trace-row');
  await expect(rows).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await expect(rows.nth(i)).toContainText('chat_agent');
    await expect(rows.nth(i)).toContainText('$0.00015');
  }
  await expect(tab.getByRole('img', { name: 'Screenshot 1 of page p1' })).toBeVisible();
  await expect(tab.getByTestId('run-total')).toContainText('$0.00060');
  await expect(tab.getByTestId('run-events')).toContainText('ops_applied');
});
