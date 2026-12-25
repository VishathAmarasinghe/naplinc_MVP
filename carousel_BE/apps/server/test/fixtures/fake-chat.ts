import type { BaseMessage } from '@langchain/core/messages';
import type { FakeResponse } from '../../../../packages/agent/src/models/fake.ts';
import { said, turn } from '../../../../packages/agent/test/team.ts';
import * as team from './fake-team.ts';

/**
 * The browser tests of the chat (VB_FAKE_ROUTES): the two agents of fake-team.ts, and a chat agent that does what the message
 * says. "accent colour" recolours the selected part; "slowly" takes its time, for a reload in the middle, "very slowly" even more, for a stop.
 * `do background {...}` calls that tool with these arguments.
 */
const textOf = (x: BaseMessage) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content));
/** The request to the chat agent, and how many of its own answers followed. */
function chat(m: BaseMessage[]): { request: string; message: string; step: number } | null {
  const i = m.findLastIndex((x) => x.getType() === 'human' && textOf(x).includes('Design outline:') && textOf(x).includes('Recent chat:'));
  if (i < 0) return null;
  const request = textOf(m[i]!);
  return { request, message: request.slice(request.lastIndexOf('Message:')), step: m.slice(i).filter((x) => x.getType() === 'ai').length };
}

function answer({ request, message, step }: NonNullable<ReturnType<typeof chat>>): FakeResponse {
  const slides = /slide \d+ of (\d+)/.exec(request)?.[1] ?? '?';
  if (message.includes('accent colour')) {
    const id = /Selected parts? JSON: [^]*?"id":"([^"]+)"/.exec(request.replace(/\\"/g, '"'))?.[1];
    if (!id) return 'Select a part first.';
    if (step === 0) return turn('apply_edit', { summary: 'Accent colour', asked: null, ops: [{ op: 'set', id, path: 'style.color', valueJson: '"$accent"' }] }, 'The user wants this part to stand out, and the accent colour is made for that.');
    return 'It is in the accent colour now.';
  }
  const order = /do ([a-z_]+) (\{[^]*\})/.exec(message);
  if (order) return step === 0 ? turn(order[1]!, JSON.parse(order[2]!)) : 'Done as you said.';
  if (step === 0 && message.includes('slowly')) return turn('read_design', {}, 'I read all slides before I say anything.');
  return `I see ${slides} slides.${request.includes('Pictures the user sent') ? ' And your picture.' : ''}`;
}

export const route = (m: BaseMessage[]): FakeResponse | undefined => {
  const made = team.route(m);
  if (made !== undefined) return made;
  if (said(m).includes('# Reviewing a design')) return { ...(said(m).includes('Mode: make') ? { slides: [], character: 'not_asked' } : {}), scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Fine.' };
  const at = chat(m);
  return at && !said(m.slice(0, 1)).includes('You check the words') ? answer(at) : undefined;
};
export const delay = (m: BaseMessage[]): number => {
  const message = chat(m)?.message;
  return message?.includes('very slowly') ? 20_000 : message?.includes('slowly') ? 3000 : team.delay(m);
};
