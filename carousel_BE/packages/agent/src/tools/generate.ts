import { z } from 'zod';
import type { LookChoices, RunStatus } from '@vb/schema';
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
export function toRunInput(message: string, at: { platform?: string; files?: string[]; slides?: number; research?: 'auto' | 'off'; look?: LookChoices } = {}): RunInput {
  const text = message.trim();
  const url = text.match(URL_RE)?.[0];
  const words = text.replace(new RegExp(URL_RE.source, 'gi'), ' ').split(/\s+/).filter(Boolean).length;
  const extra = {
    ...(at.platform ? { platform: at.platform } : {}), ...(at.slides ? { slides: at.slides } : {}), ...(at.research ? { research: at.research } : {}), ...(at.look ? { look: at.look } : {}),
    ...(at.files?.length ? { extraSources: at.files.map((file) => ({ kind: 'file' as const, file })) } : {}),
  };
  if (words > NOTES_MIN_WORDS) return { kind: 'notes', text, ...extra };
  if (url) return { kind: 'link', url, ...extra };
  return { kind: 'idea', text, ...extra };
}

export const NEEDS_TEXT_REPLY = "I couldn't read that page; paste the text instead.";
export const BUSY_REPLY = 'Approve the storyline or pick a design first, or cancel the run.';

/** The chat reply after a generation run stopped: what the user should do next. */
export async function replyForRun(rt: Runtime, projectId: string, runId: string, status: RunStatus): Promise<string> {
  if (status === 'needs_text') return NEEDS_TEXT_REPLY;
  if (status === 'failed') return 'Something went wrong while making the carousel; try again.';
  if (status === 'cancelled') return 'Stopped. Nothing of it was put into the carousel.';
  if (status === 'stopped') return 'It stopped before it was finished. Everything so far is saved: "Continue" goes on from there.';
  if (status === 'done') return 'Saved the carousel. Ask me for any changes.';
  const record = await readRunRecord(rt.store, projectId, runId);
  const kind = record?.interrupt?.kind;
  if (kind === 'question') return (record!.interrupt!.data as { question: string }).question;
  if (kind === 'approve_copy') return 'Here is the storyline of your carousel, slide by slide. Change what you like, then approve it, or ask the content agent for a change.';
  if (kind === 'pick_concept') return 'Pick the look you like, or ask for three more. Each shows its cover and first slide; the designer then draws the other slides in that look.';
  return 'Working on it.';
}

export { activeRun };

/** Starts the generation graph from the chat message; the graph's cards take over, so the chat turn ends. */
export const generateTool: AgentTool<Record<string, never>> = {
  name: 'generate',
  description: 'Make a new carousel from the user\'s message (notes, a link or an idea), starting with its storyline. Use when the user asks for a new carousel, or the design is empty. When this carousel has slides already, nothing is started: the user is offered a new carousel beside it.',
  schema: z.object({}).strict() as unknown as z.ZodType<Record<string, never>>,
  label: () => 'Starting a new carousel',
  async run(_args, s) {
    // The slides that are there are never written over: another subject is another carousel.
    if (s.draft.design.pages.some((p) => p.root.children?.length)) {
      s.sink.emit({ type: 'new_carousel', text: s.message });
      return { text: 'This carousel stays as it is. I can make the other one as a new carousel: press "Make a new carousel".', image: null, endTurn: true };
    }
    const { runId, status } = await startRun(s.rt, { projectId: s.projectId, input: toRunInput(s.message, s), mode: 'interactive', sink: s.sink });
    return { text: await replyForRun(s.rt, s.projectId, runId, status), image: null, endTurn: true };
  },
};
