import { expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import { sampleDesign } from '../../test/helpers.ts';
import { shortcut, type ChatInput } from './shortcuts.ts';

const input = (message: string, selection: ChatInput['selection'] = null): ChatInput => ({ projectId: 'p', message, selection, format: 'single', runId: 'r' });
const empty = (): Design => sampleDesign((d) => { for (const p of d.pages) { (p.root as { children?: unknown[] }).children = []; } d.claims = []; });

test('shortcuts: undo phrases, stale selection, empty design with a long message, otherwise null', () => {
  const d = sampleDesign();
  for (const m of ['undo', 'Undo that.', ' undo it! ']) expect(shortcut(input(m), d)).toEqual({ kind: 'undo' });
  expect(shortcut(input('undo the colour change'), d)).toBeNull();
  expect(shortcut(input('make this bolder', { nodeId: 'n404' }), d)).toEqual({ kind: 'stale_selection' });
  expect(shortcut(input('make this bolder', { nodeId: 'n2' }), d)).toBeNull();
  expect(shortcut(input('a post about small teams shipping faster'), empty())).toEqual({ kind: 'generate' });
  expect(shortcut(input('hello there'), empty())).toBeNull();
});
