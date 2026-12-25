import { expect, test } from 'vitest';
import { ago, nameFrom } from './works.ts';

test('a post is named after the first line of its message, cut between words, never twice the same', () => {
  expect(nameFrom('  Three myths \n and more', [])).toBe('Three myths');
  expect(nameFrom('What clients never see behind one good post, and why it costs that', [])).toBe('What clients never see behind one good post…');
  expect(nameFrom('x'.repeat(90), [])).toBe(`${'x'.repeat(48)}…`);
  expect(nameFrom('Three myths', ['Three myths'])).toBe('Three myths 2');
});

test('the time since a change in words', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  expect(ago('2026-12-25T11:59:40Z', now)).toBe('just now');
  expect(ago('2026-12-25T11:40:00Z', now)).toBe('20 minutes ago');
  expect(ago('2026-12-24T10:00:00Z', now)).toBe('yesterday');
  expect(ago('2026-12-26T10:00:00Z', now)).toBe('just now');
});
