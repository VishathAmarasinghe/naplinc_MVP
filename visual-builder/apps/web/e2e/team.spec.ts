import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { FileStore } from '@vb/store';
import { ANSWER, ASK, SHORT_HEADLINE } from './fixtures/fake-team.ts';
import { frame, open, WORKSPACE } from './helpers.ts';

/**
 * Plan phase 5: the two agents in the app, with the scripted model of fixtures/fake-team.ts. The words card, the agents'
 * thinking and conversation in the chat, the drafts, the polish with "Stop and keep this", the changed words, and Continue
 * after a server stop.
 */

test.setTimeout(120_000);

const NOTES = [
  'One tap feeds the kitchen, the bath and the garden.',
  'We closed it for a day and saved 40 litres.',
  'Most people never look at their main tap until something breaks, and then they cannot find it in a hurry. This post is for them, and it should feel calm and practical rather than alarming.',
].join('\n\n');

async function toWords(page: Page, request: APIRequestContext, name: string) {
  const res = await request.post('/api/projects', { data: { name, format: 'single' } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  await open(page, name);
  await expect(page.getByRole('radiogroup', { name: 'Engine' }).getByRole('radio', { name: 'Two agents' })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel('Message').fill(NOTES);
  await page.getByRole('button', { name: 'Send' }).click();
  const words = page.getByRole('region', { name: 'Words review' });
  await expect(words).toBeVisible({ timeout: 30_000 });
  return { id, words };
}

test('two agents: words card, a comment back to the content agent, the drafts with the agents\' thinking and conversation, polish stopped by hand, changed words', async ({ page, request }) => {
  const { words } = await toWords(page, request, `Team ${Date.now()}`);
  await expect(words.getByLabel('Headline (h1)')).toHaveValue('One tap feeds three places');
  await expect(words.getByText('“We closed it for a day and saved 40 litres.”')).toBeVisible();

  // The content agent's work is in the chat, folded: its thinking and its tools open on a click.
  const lane = page.getByTestId('lane-words');
  await expect(lane).toContainText('Content agent · writing the words');
  await lane.getByRole('button', { name: /Content agent · writing the words/ }).click();
  await expect(lane.getByText('Checking the facts').first()).toBeVisible();
  await lane.getByRole('button', { name: 'What it thought' }).first().click();
  await expect(lane.getByText('The notes give two facts with exact quotes')).toBeVisible();
  await expect(lane.getByTestId('agent-message')).toContainText('This is for people with a garden');

  // A comment goes back to the content agent; the card comes back with the shorter headline.
  await words.getByLabel('Ask the content agent for a change').fill('Make the headline shorter.');
  await words.getByRole('button', { name: 'Ask for this change' }).click();
  await expect(page.getByRole('region', { name: 'Words review' }).getByLabel('Headline (h1)')).toHaveValue(SHORT_HEADLINE, { timeout: 20_000 });
  await expect(page.getByRole('region', { name: 'Words review' }).getByText('version 2')).toBeVisible();
  await page.getByRole('region', { name: 'Words review' }).getByRole('button', { name: 'Approve the words' }).click();

  // Three drafts; draft 1 holds a conversation between the designer and the content agent.
  const drafts = page.getByRole('region', { name: 'Drafts' });
  await expect(drafts.getByRole('heading', { name: 'Pick a draft' })).toBeVisible({ timeout: 45_000 });
  await expect(drafts.getByRole('button', { name: /Preview draft \d/ })).toHaveCount(3);
  const d1 = page.getByTestId('lane-c1');
  await d1.getByRole('button', { name: /Draft 1/ }).click();
  await expect(d1.getByText('Designer → Content agent')).toBeVisible();
  await expect(d1.getByText(ASK)).toBeVisible();
  await expect(d1.getByText('Content agent → Designer')).toBeVisible();
  await expect(d1.getByText(ANSWER)).toBeVisible();
  await expect(d1.getByRole('img', { name: 'Version 1' })).toBeVisible();
  await d1.getByRole('button', { name: /draw_page/ }).click();
  await expect(d1.getByText(/characters of HTML/)).toBeVisible();

  // Pick draft 2: the designer polishes it; "Stop and keep this" saves what it has.
  await drafts.getByRole('button', { name: 'Preview draft 2' }).click();
  const banner = page.getByRole('status', { name: 'Concept preview' });
  await expect(banner).toContainText('Previewing draft 2');
  await banner.getByRole('button', { name: 'Use and polish this' }).click();
  const polish = page.getByRole('region', { name: 'Polishing' });
  await expect(polish).toBeVisible({ timeout: 20_000 });
  await polish.getByRole('button', { name: 'Stop and keep this' }).click();
  await expect(page.getByTestId('canvas-panel').getByText('version 2')).toBeVisible({ timeout: 30_000 });
  await expect(polish).toBeHidden();
  await expect(frame(page).getByText('three places')).toBeVisible();
  const changed = page.getByRole('region', { name: 'Changed words' });
  await expect(changed).toContainText('Words after design · draft 2');
  await expect(page.getByText(/Saved the design \(version 2\)/)).toBeVisible();
  await expect(drafts).toBeHidden();
  // The polish is its own lane in the answer to the pick; it ended before its six slow steps were used.
  const polished = page.getByTestId('lane-c2').last();
  await expect(polished).toContainText('Polishing draft 2');
  await polished.getByRole('button', { name: /Polishing draft 2/ }).click();
  await expect(polished.getByText(/Polish finished/)).toBeVisible();
  expect(await polished.getByRole('button', { name: /find_icon/ }).count()).toBeLessThan(6);
});

test('a run a server stop broke off: after a reload the agents\' work so far is shown, and Continue goes on from the last step', async ({ page, request }) => {
  const name = `Stopped ${Date.now()}`;
  const { id } = await toWords(page, request, name);
  // What recoverRuns does at a server start for a two-agent run that was not waiting at a card.
  const store = new FileStore(WORKSPACE);
  const { runId } = JSON.parse((await store.readProjectFile(id, 'runs/latest-generation.json'))!.toString('utf8')) as { runId: string };
  const record = JSON.parse((await store.readProjectFile(id, `runs/${runId}/run.json`))!.toString('utf8')) as Record<string, unknown>;
  await store.writeProjectFile(id, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'stopped' }));

  await page.reload();
  await open(page, name);
  const stopped = page.getByRole('region', { name: 'Stopped run' });
  await expect(stopped).toBeVisible();
  await expect(page.getByText('The agents’ work on this design so far')).toBeVisible();
  await expect(page.getByTestId('lane-words')).toContainText('3 steps');
  await stopped.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('region', { name: 'Words review' })).toBeVisible({ timeout: 20_000 });
  await expect(stopped).toBeHidden();
});
