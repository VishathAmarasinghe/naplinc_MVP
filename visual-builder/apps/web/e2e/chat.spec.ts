import { expect, test } from '@playwright/test';
import { cleanSample, clickPart, frame, open, seedProject, selection } from './helpers.ts';

// The e2e server runs with VB_FAKE_MODEL=apps/web/e2e/fixtures/fake-edit.json, one scripted queue for every test in order:
// run 1 (read_design, apply_edit n2 colour $accent, screenshot p1, reply; a colour change moves nothing, so no design review), then
// run 2 (apply_edit n2 56px, reply, failed review, polish: centre n2, reply, passed review).
test.describe.configure({ mode: 'serial' });
const name = `Chat ${Date.now()}`;

test('chat e2e with fake model: select headline, "make this yellow", steps show "Reading the design" and "Applying 1 change", change card lists the op; Undo reverts', async ({ page, request }) => {
  await seedProject(request, name, cleanSample());
  await open(page, name);
  const headline = frame(page).locator('[data-vb-id="n2"]');
  const before = await headline.evaluate((e) => getComputedStyle(e).color);
  await clickPart(page, '[data-vb-id="n2"]');
  await expect(selection(page)).toHaveText('n2');

  const chat = page.getByTestId('chat-panel');
  await chat.getByRole('textbox', { name: 'Message' }).fill('make this yellow');
  await chat.getByRole('button', { name: 'Send' }).click();

  await expect(chat.getByText('make this yellow')).toBeVisible();
  const steps = chat.getByTestId('step-list');
  await expect(steps.getByText('Reading the design')).toBeVisible();
  await expect(steps.getByText('Applying 1 change')).toBeVisible();
  await expect(steps.getByText('Looking at page 1')).toBeVisible();
  await expect(steps.getByText('Checking the headline first.')).toBeVisible();
  await expect(chat.getByText('Made the headline yellow.')).toBeVisible();

  const card = chat.getByTestId('change-card');
  await expect(card).toContainText('Yellow headline');
  await expect(card).toContainText('Set Headline color to $accent');
  await expect(headline).toHaveCSS('color', 'rgb(255, 201, 74)');

  await card.getByRole('button', { name: 'Undo' }).click();
  await expect(headline).toHaveCSS('color', before);
  await expect(card).toContainText('Undone');

  // The chat log survives a reload.
  await page.reload();
  await expect(page.getByTestId('chat-panel').getByText('Made the headline yellow.')).toBeVisible();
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

test('"make the title calmer": "Reviewing the design" step, an "Also adjusted" list and "Design review: passed after polish"; the Run tab shows both rounds', async ({ page }) => {
  await open(page, name);
  const chat = page.getByTestId('chat-panel');
  await chat.getByRole('textbox', { name: 'Message' }).fill('make the title calmer');
  await chat.getByRole('button', { name: 'Send' }).click();

  await expect(chat.getByText('Made the title calmer and centred it to line up with the image.')).toBeVisible();
  await expect(chat.getByTestId('step-list').last().getByText('Reviewing the design').first()).toBeVisible();
  const card = chat.getByTestId('change-card').last();
  await expect(card).toContainText('Calmer title');
  await expect(card).toContainText('Set Headline font-size to 56px');
  await expect(card.getByTestId('also-adjusted')).toContainText('Set Headline text-align to center');
  await expect(card.getByTestId('review-line')).toHaveText('Design review: passed after polish');
  await expect(frame(page).locator('[data-vb-id="n2"]')).toHaveCSS('text-align', 'center');

  await page.getByRole('button', { name: 'Debug' }).click();
  await page.getByRole('tab', { name: 'Run' }).click();
  const rounds = page.getByTestId('run-tab').getByTestId('review-round');
  await expect(rounds).toHaveCount(2);
  await expect(rounds.nth(0)).toContainText('Design review 1: not passed');
  await expect(rounds.nth(0)).toContainText('P1 p1 n2: The title sits off-centre over the centred image. Fix: Centre the title.');
  await expect(rounds.nth(1)).toContainText('Design review 2: passed');
});
