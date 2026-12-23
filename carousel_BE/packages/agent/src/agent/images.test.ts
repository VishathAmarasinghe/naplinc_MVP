import { expect, test } from 'vitest';
import type { AgentMessage } from '../models/messages.ts';
import { trimImages } from './images.ts';

const img = (caption: string) => ({ png: Buffer.from(caption), detail: 'low' as const, caption });

test('trimImages keeps the latest 2 images and replaces older ones with the removed note', () => {
  const messages: AgentMessage[] = [
    { role: 'user', text: 'Make it pop', images: [] },
    { role: 'user', text: 'Screenshot of p1:', images: [img('p1')] },
    { role: 'tool', toolCallId: 'c1', text: 'ok' },
    { role: 'user', text: 'Screenshot of p2:', images: [img('p2')] },
    { role: 'user', text: 'Screenshot of p1:', images: [img('p1b')] },
  ];
  const out = trimImages(messages, 2);
  expect(out[1]).toEqual({ role: 'user', text: 'Screenshot of p1: [earlier screenshot of p1 removed]', images: [] });
  expect((out[3] as { images: unknown[] }).images).toHaveLength(1);
  expect((out[4] as { images: unknown[] }).images).toHaveLength(1);
  expect((messages[1] as { images: unknown[] }).images).toHaveLength(1);   // input untouched
});
