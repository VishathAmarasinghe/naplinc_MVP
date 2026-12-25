import { expect, test } from 'vitest';
import { CHAT, chatWidth } from './ui.ts';

test('the chat is never narrower or wider than its limits, and always whole pixels', () => {
  expect(CHAT).toEqual({ min: 300, start: 340, max: 560 });
  expect([100, 300, 421.6, 560, 2000].map(chatWidth)).toEqual([300, 300, 422, 560, 560]);
});
