import { z } from 'zod';
import type { Engine, RunStatus } from '@vb/schema';
import { activeRun, readRunRecord, startRun } from '../graph/runs.ts';
import type { RunInput } from '../nodes/ingest.ts';
import type { Runtime } from '../runtime.ts';
import type { AgentTool } from './types.ts';

const URL_RE = /https?:\/\/[^\s<>"')]+/i;
const NOTES_MIN_WORDS = 40;

/**
 * More than 40 words besides any URL → notes (pasted text keeps its links as text: after "paste the text instead" the
 * paste usually has some); otherwise a URL → link; otherwise an idea.
 */
export function toRunInput(message: string, format: 'single' | 'carousel', platform?: string): RunInput {
  const text = message.trim();
  const url = text.match(URL_RE)?.[0];
  const words = text.replace(new RegExp(URL_RE.source, 'gi'), ' ').split(/\s+/).filter(Boolean).length;
  const extra = platform ? { platform } : {};
  if (words > NOTES_MIN_WORDS) return { kind: 'notes', text, format, ...extra };
  if (url) return { kind: 'link', url, format, ...extra };
  return { kind: 'idea', text, format, ...extra };
}

/** The system that makes a new design: the two agents for a single post (plan phase 5), the classic steps for a carousel. */
export const engineFor = (format: 'single' | 'carousel', asked?: Engine): Engine => (format === 'carousel' ? 'classic' : asked ?? 'team');

export const NEEDS_TEXT_REPLY = "I couldn't read that page; paste the text instead.";
export const BUSY_REPLY = 'Approve the words (or the brief) or pick a design first, or cancel the run.';

/** The chat reply after a generation run stopped: what the user should do next. */
export async function replyForRun(rt: Runtime, projectId: string, runId: string, status: RunStatus): Promise<string> {
  if (status === 'needs_text') return NEEDS_TEXT_REPLY;
  if (status === 'failed') return 'Something went wrong while making the design; try again.';
  if (status === 'done') return 'Saved the design. Ask me for any changes.';
  const record = await readRunRecord(rt.store, projectId, runId);
  const kind = record?.interrupt?.kind;
  if (kind === 'question') return (record!.interrupt!.data as { question: string }).question;
  if (kind === 'approve_brief') return "Here's the brief. Check the facts, then approve it.";
  if (kind === 'approve_copy') return 'Here are the words for the post. Change what you like, then approve them, or ask the content agent for a change.';
  if (kind === 'pick_concept') return record?.engine === 'team' ? 'Pick the draft you like, or ask for three more. The designer then polishes it.' : 'Pick the concept you like, or ask for three more.';
  return 'Working on it.';
}

export { activeRun };

/** Starts the generation graph from the chat message; the graph's cards take over, so the chat turn ends. */
export const generateTool: AgentTool<Record<string, never>> = {
  name: 'generate',
  description: 'Make a new design from the user\'s message (notes, a link or an idea): the words, then three drafts to pick from. Use when the user asks for a new post or the design is empty.',
  schema: z.object({}).strict() as unknown as z.ZodType<Record<string, never>>,
  label: () => 'Starting a new design',
  async run(_args, s) {
    const { runId, status } = await startRun(s.rt, { projectId: s.projectId, input: toRunInput(s.message, s.format, s.platform), mode: 'interactive', sink: s.sink, engine: engineFor(s.format, s.engine) });
    return { text: await replyForRun(s.rt, s.projectId, runId, status), image: null, endTurn: true };
  },
};
