import { expect, type Page } from '@playwright/test';
import { saved } from './kit';

/** The same wish by hand and by chat (plan 5.10 B): done by hand, taken back, asked of the scripted chat agent, compared, taken back in the chat. */

export const chat = (page: Page) => page.getByRole('complementary', { name: 'Chat' });
const field = (page: Page) => chat(page).getByRole('textbox', { name: 'Message' });
export const now = (page: Page): Promise<unknown> => page.evaluate(() => { const { theme, tokens, fonts, pages } = window.__carousel.state().view.design as unknown as Record<string, unknown>; return { theme, tokens, fonts, pages }; });

/** What does not count: who made it, and the ids of new parts, which are random. Ids get the number of their first appearance. */
export function plain(design: unknown): unknown {
  const seen = new Map<string, string>();
  const idOf = (v: string) => { if (!seen.has(v)) seen.set(v, `#${seen.size}`); return seen.get(v)!; };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'mine' && k !== 'locked').sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, (k === 'id' || k === 'link' || k === 'group') && typeof x === 'string' ? idOf(x) : walk(x)]));
  };
  return walk(design);
}
/** A place or a size on the slide, by the end of its path; a focus is a share and no place. */
const PLACE = /(?<!focus|at)\.(x|y|w|h|cx|cy|size|left|top|right|bottom|width|height|font-size)$/;
/** Where two designs differ. Places are measured in two windows of different size, so half a pixel is the same place. */
export function differences(a: unknown, b: unknown, at = ''): string[] {
  const number = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && /^-?[\d.]+px$/.test(v) ? parseFloat(v) : null);
  const [x, y] = [number(a), number(b)];
  if (x !== null && y !== null) return Math.abs(x - y) <= (PLACE.test(at) ? 0.75 : 0.011) ? [] : [`${at}: ${x} by hand, ${y} by chat`];
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a === b ? [] : [`${at}: ${JSON.stringify(a)?.slice(0, 120)} by hand, ${JSON.stringify(b)?.slice(0, 120)} by chat`];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => differences((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`));
}

export const undoAll = async (page: Page, before: unknown) => {
  for (let i = 0; i < 12 && differences(before, await now(page)).length; i++) { await page.getByRole('button', { name: 'Undo', exact: true }).first().click(); await saved(page); }
  expect(await now(page)).toEqual(before);
};
export async function ask(page: Page, tool: string, args: Record<string, unknown>): Promise<void> {
  const answers = await page.locator('[data-answer]').count();
  await field(page).fill(`Please do ${tool} ${JSON.stringify({ summary: 'As you said', ...(tool === 'add_part' ? {} : { asked: null }), ...args })}`);
  await field(page).press('Enter');
  // Its own answer, not the one before. Words that have no source yet are named under it.
  await expect(page.locator('[data-answer]')).toHaveCount(answers + 1, { timeout: 60_000 });
  await expect(page.locator('[data-answer]').last()).toContainText('Done as you said.');
  await expect(page.locator('[data-answer]').last()).not.toContainText('did not run');
  await expect(page.locator('button[aria-label="Send"]')).toBeVisible({ timeout: 60_000 });
}
/** By hand, back, by chat, compared, and back with the button in the chat. */
export async function same(page: Page, byHand: () => Promise<void>, tool: string, args: Record<string, unknown> | (() => Record<string, unknown> | Promise<Record<string, unknown>>)): Promise<void> {
  const before = await now(page);
  await byHand();
  await saved(page);
  const hand = await now(page);
  expect(differences(before, hand), 'the hand changed something').not.toEqual([]);
  // What it needs of the slides as they are with the change of the hand.
  const wish = typeof args === 'function' ? await args() : args;
  await page.evaluate(() => window.__carousel.select(null));
  await undoAll(page, before);
  await ask(page, tool, wish);
  await expect.poll(async () => differences(plain(hand), plain(await now(page))).slice(0, 8), { timeout: 10_000, message: await chat(page).getByRole('log').innerText() }).toEqual([]);
  const change = chat(page).getByRole('region', { name: 'Change' }).last();
  await change.getByRole('button', { name: 'Undo' }).click();
  await expect(change).toContainText('Undone');
  await expect.poll(async () => differences(before, await now(page))).toEqual([]);
}
