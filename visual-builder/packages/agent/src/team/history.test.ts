import { expect, test } from 'vitest';
import type { Storage } from '@vb/store';
import { boardsInView, inView, lastReceived, loadTalk, type TalkMessage } from './history.ts';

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

test('moodboards are kept by skill, apart from the screenshots: the boards of the last two skills loaded, the newest copy of each', async () => {
  const store = { readProjectFile: async (_p: string, f: string) => Buffer.from(f) } as unknown as Storage;
  const board = (skill: string, i = 1) => ({ file: `${skill}-${i}.png`, detail: 'high' as const, caption: `${skill} moodboard ${i}`, board: skill });
  const shot = (file: string) => ({ file, detail: 'high' as const, caption: file.replace('.png', '') });
  const talk: TalkMessage[] = [
    { role: 'user', text: 'middle', images: [board('middle', 1), board('middle', 2)] },
    { role: 'user', text: 'page 1', images: [shot('v1.png')] },
    { role: 'user', text: 'title', images: [board('title')] },
    { role: 'user', text: 'page 2', images: [shot('v2.png')] },
    { role: 'user', text: 'page 3', images: [shot('v3.png')] },
    { role: 'user', text: 'footer', images: [board('footer')] },
    { role: 'user', text: 'middle again', images: [board('middle', 1), board('middle', 2)] },
  ];
  const out = (await loadTalk(store, 'p', talk, 2)) as { text: string; images: { caption: string }[] }[];
  expect(out.map((m) => [m.text, m.images.map((i) => i.caption)])).toEqual([
    ['middle [middle moodboard 1: shown again further on] [middle moodboard 2: shown again further on]', []],
    ['page 1 [earlier picture of v1 removed]', []],
    ['title [title moodboard 1 is out of view: load_skill title again to see it]', []],
    ['page 2', ['v2']], ['page 3', ['v3']],
    ['footer', ['footer moodboard 1']], ['middle again', ['middle moodboard 1', 'middle moodboard 2']],
  ]);
  expect(boardsInView(talk)).toEqual(['footer', 'middle']);
  expect(inView(['middle', 'title', 'footer', 'title'])).toEqual(['footer', 'title']);
  expect(boardsInView([])).toEqual([]);
});
