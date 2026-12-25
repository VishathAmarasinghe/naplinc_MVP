import { expect, test, type Page } from '@playwright/test';
import { copyOf, openCarousel, saved } from './kit';

test.setTimeout(75_000);
/** The chat of the right sidebar (docs/carousel-frontend-plan.md 5.9), with scripted agents: fake-chat.ts of the backend. */

const chat = (page: Page) => page.getByRole('complementary', { name: 'Chat' });
const log = (page: Page) => chat(page).getByRole('log');
const field = (page: Page) => chat(page).getByRole('textbox', { name: 'Message' });
const send = async (page: Page, text: string) => { await field(page).fill(text); await field(page).press('Enter'); };
const idle = (page: Page) => expect(chat(page).getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 90_000 });
/** The first text of the open slide. */
const aText = (page: Page) => page.evaluate(() => {
  const c = window.__carousel;
  const { pageId } = c.state();
  return c.ids(pageId).find((id) => /^(H1|H2|P)$/.test(c.element(pageId, id)?.tagName ?? ''))!;
});
const colourOf = (page: Page, id: string) => page.evaluate((x) => { const c = window.__carousel; const el = c.element(c.state().pageId, x)!; return el.ownerDocument.defaultView!.getComputedStyle(el).color; }, id);

test('a change about the selected part: thinking, tool, change and answer; it is on the slide, comes back after a reload, and goes with Undo', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Template dark-tape-labels'));
  // An open chat does not take the keyboard from the slide.
  await expect(log(page)).toContainText('Say what should be different');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
  const id = await aText(page);
  const was = await colourOf(page, id);
  await page.evaluate((x) => window.__carousel.select(x), id);
  await expect(chat(page).locator('[data-about]')).toContainText('on slide 1');
  await send(page, 'Put this in the accent colour');
  await expect(log(page).locator('[data-answer]')).toHaveText('It is in the accent colour now.');
  await idle(page);
  await expect.poll(() => colourOf(page, id)).not.toBe(was);
  const change = log(page).getByRole('region', { name: 'Change' });
  await expect(change).toContainText('Accent colour');
  await log(page).getByRole('button', { name: /Thought briefly/ }).click();
  await expect(log(page)).toContainText('the accent colour is made for that');
  await log(page).getByRole('button', { name: /Thought briefly/ }).click();
  await expect(log(page)).not.toContainText('the accent colour is made for that');
  const live = await log(page).innerText();

  await page.reload();
  await expect(log(page).locator('[data-answer]')).toBeVisible();
  expect(await log(page).innerText()).toBe(live);
  await page.waitForFunction((x) => { const c = window.__carousel; return !!c?.state().view && !!c.element(c.state().pageId, x); }, id);
  // The line under the message selects the part again.
  await log(page).getByTitle('Show it on the slide').click();
  expect(await page.evaluate(() => window.__carousel.state().chosen)).toEqual([id]);

  await change.getByRole('button', { name: 'Undo' }).click();
  await expect(change).toContainText('Undone');
  await expect.poll(() => colourOf(page, id)).toBe(was);
  await page.reload();
  await expect(change).toContainText('Undone');
});

test('a hand edit made just before the message is saved first, and one made while the agents work is kept', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Template winding-road-map'));
  const id = await aText(page);
  await page.evaluate((x) => window.__carousel.select(x), id);
  await page.keyboard.press('ArrowRight');
  await send(page, 'Look at everything slowly, and say how many slides there are');
  await expect(chat(page).getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.evaluate((x) => window.__carousel.select(x), id);
  await page.locator('[data-rail]').focus().catch(() => {});
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const place = () => page.evaluate((x) => { const c = window.__carousel; return c.boxes(c.state().pageId)[x]![0]; }, id);
  const before = await place();
  await page.keyboard.press('ArrowRight');
  await idle(page);
  await saved(page);
  expect(await place()).toBeGreaterThan(before);
  await expect(log(page).locator('[data-answer]')).toContainText('slides.');
});

test('a reload in the middle goes on where it was; another conversation says who works, and Stop ends it', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 1'));
  await send(page, 'Read it slowly');
  await expect(log(page).locator('[data-tool="read_design"]')).toBeVisible({ timeout: 20_000 }); // its answer takes 3 s
  await page.reload();
  await expect(log(page).locator('[data-tool="read_design"]')).toBeVisible();
  await expect(chat(page).getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(log(page).locator('[data-answer]')).toContainText('slides.');
  await idle(page);
  await expect(log(page).locator('[data-turn]')).toHaveCount(1);

  await send(page, 'Once more, very slowly');
  await chat(page).getByRole('button', { name: 'New conversation' }).click();
  await expect(chat(page)).toContainText('The agents are working in Read it slowly');
  await chat(page).getByRole('button', { name: 'Read it slowly' }).click();
  await expect(log(page).locator('[data-turn]')).toHaveCount(2);
  await chat(page).getByRole('button', { name: 'Stop' }).click();
  await expect(log(page)).toContainText('Stopped. Nothing was changed.');
  await idle(page);
});

test('conversations: a new one is empty, the list finds, renames, deletes and puts back; the slides stay', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 2'));
  const design = () => page.evaluate(() => JSON.stringify(window.__carousel.state().view.design));
  const was = await design();
  await send(page, 'How many slides are there?');
  await idle(page);
  await chat(page).getByRole('button', { name: 'New conversation' }).click();
  await expect(log(page).locator('[data-turn]')).toHaveCount(0);
  await send(page, 'And the colours?');
  await idle(page);
  await chat(page).getByRole('button', { name: 'Conversations' }).click();
  const list = chat(page).getByRole('list', { name: 'Conversations' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('listitem').first()).toContainText('And the colours?');
  await chat(page).getByLabel('Search the conversations').fill('many');
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await list.getByRole('button', { name: 'Rename “How many slides are there?”' }).click();
  await chat(page).getByLabel('Name of the conversation').fill('Counting');
  await chat(page).getByLabel('Name of the conversation').press('Enter');
  await expect(list).toContainText('Counting');
  await list.getByRole('button', { name: 'Delete “Counting”' }).click();
  await expect(chat(page).getByRole('region', { name: 'Deleted conversations' })).toContainText('Counting');
  await chat(page).getByRole('button', { name: 'Put back' }).click();
  await list.getByRole('button', { name: /^Counting/ }).click();
  await expect(log(page)).toContainText('How many slides are there?');
  expect(await design()).toBe(was);
});

test('the menus open the chat with the sentence begun, and a picture goes with a message', async ({ page, request }) => {
  await openCarousel(page, await copyOf(request, 'Real 3'));
  await page.getByRole('button', { name: 'Slide 2', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Redraw this slide in chat' }).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('Draw slide 2 again: ');
  await field(page).fill('');
  await page.evaluate((x) => window.__carousel.select(x), await aText(page));
  await page.getByRole('toolbar', { name: 'Selected part' }).getByRole('button', { name: 'Ask in chat' }).click();
  await expect(field(page)).toBeFocused();
  await chat(page).getByRole('button', { name: 'Not about this part' }).click();
  await expect(chat(page).locator('[data-about]')).toHaveText('About: slide 2');

  const chooser = page.waitForEvent('filechooser');
  await chat(page).getByRole('button', { name: 'Add a picture' }).click();
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 80, height: 80 } });
  await (await chooser).setFiles({ name: 'mine.png', mimeType: 'image/png', buffer: png });
  await expect(chat(page).getByRole('list', { name: 'Pictures of this message' }).getByAltText('mine.png')).toBeVisible();
  await send(page, 'What do you see?');
  await expect(log(page).locator('[data-answer]')).toContainText('And your picture.');
  await expect(log(page).getByAltText('mine.png')).toBeVisible();
});

test('a new carousel is one conversation: words, looks and drawing, through a reload at every step', async ({ page, request }) => {
  test.setTimeout(150_000);
  const { id } = await (await request.post('/api/projects', { data: { name: 'New one', format: 'carousel' } })).json() as { id: string };
  await page.goto(`/c/${id}`);
  // Without waiting for anything.
  await send(page, 'One tap feeds the kitchen, the bath and the garden. We closed it for a day and saved 40 litres.');
  const words = log(page).getByRole('region', { name: 'The words' });
  const approve = words.getByRole('button', { name: /^Approve/ });
  await expect(approve).toBeVisible({ timeout: 60_000 });
  await idle(page);
  await expect(log(page).locator('[data-lane="words"]')).toContainText('Content agent → Designer');
  await page.reload();
  await expect(approve).toBeEnabled();
  await words.getByLabel('Title of slide 2').fill('Three places, one tap');
  await approve.click();
  await expect(log(page)).toContainText('You approved the words, with 1 text of your own');
  await page.reload();
  const looks = log(page).getByRole('region', { name: 'The looks' });
  await expect(looks.getByRole('radio')).toHaveCount(3, { timeout: 120_000 });
  await idle(page);
  await looks.getByRole('radio', { name: 'Look 1' }).click();
  await looks.getByRole('button', { name: 'Use look 1' }).click();
  await expect(log(page)).toContainText('You picked look 1');
  await expect(chat(page).getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.reload();
  await expect(log(page).locator('[data-turn]')).toHaveCount(3);
  await expect(chat(page).getByRole('button', { name: 'Stop' })).toBeVisible();
  await idle(page);
  await expect.poll(() => page.evaluate(() => window.__carousel.state().view.design.pages.length)).toBeGreaterThan(3);
  await expect(page.getByText('Nothing is drawn in this carousel yet.')).toHaveCount(0);
  await expect(log(page).getByRole('alert')).toHaveCount(0);
  await expect(looks.getByRole('radio')).toHaveCount(0);
  await expect(log(page).locator('[data-turn]')).toHaveCount(3);
});
