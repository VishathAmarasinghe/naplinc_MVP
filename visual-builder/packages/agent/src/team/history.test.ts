import { expect, test } from 'vitest';
import type { Storage } from '@vb/store';
import { lastReceived, loadTalk, type TalkMessage } from './history.ts';

test('pictures are read from their files for the call: only the last ones, older and lost ones become a note', async () => {
  const read: string[] = [];
  const store = { readProjectFile: async (_p: string, f: string) => { read.push(f); return f === 'gone.png' ? null : Buffer.from(f); } } as unknown as Storage;
  const shot = (file: string) => ({ file, detail: 'low' as const, caption: file.replace('.png', '') });
  const talk: TalkMessage[] = [
    { role: 'user', text: 'one', images: [shot('a.png'), shot('b.png')] },
    { role: 'assistant', text: '', toolCalls: [{ id: 'c1', name: 'x', args: {} }] }, { role: 'tool', toolCallId: 'c1', text: 'ok' },
    { role: 'user', text: 'two', images: [shot('gone.png')] },
  ];
  const out = await loadTalk(store, 'p', talk, 2);
  expect(out).toEqual([
    { role: 'user', text: 'one [earlier picture of a removed]', images: [{ png: Buffer.from('b.png'), detail: 'low', caption: 'b' }] },
    talk[1], talk[2], { role: 'user', text: 'two [earlier picture of gone removed]', images: [] },
  ]);
  expect(read.sort()).toEqual(['b.png', 'gone.png']);
  expect(lastReceived(talk)).toBe('two');
});
