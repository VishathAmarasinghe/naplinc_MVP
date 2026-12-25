import type { ApplyOutcome } from '@vb/ops';
import type { Operation } from '@vb/schema';

const flat = (t: string) => t.toLowerCase().replace(/[“”„"'‘’`]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Whether the user's message really holds the words the agent quotes from it (plan 5.10, rule 2: a wish beats what was edited
 * by hand, a side effect does not). `note`: what the agent hears when it quoted something else.
 */
export function askedFor(quote: string | null, message: string): { asked: boolean; note: string } {
  const words = flat(quote ?? '');
  if (!words) return { asked: false, note: '' };
  const asked = ` ${flat(message).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `.includes(` ${words.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `);
  return { asked, note: asked ? '' : `"${quote}" is not in the user's message, so what they edited by hand was kept.` };
}

const targetOf = (op: Operation): string => ('id' in op ? op.id : 'pageId' in op ? op.pageId : op.op);
/** What of the user's own work was replaced, for the agent to tell them. */
export const openedLine = ({ opened }: Pick<ApplyOutcome, 'opened'>): string =>
  (opened.length ? `Replaced although the user had edited it by hand, because they asked for it. Say so in your answer: ${[...new Set(opened.map((o) => o.message))].join('; ')}.` : '');
/** What was left because the user edited it by hand. */
export const heldTargets = (out: Pick<ApplyOutcome, 'skipped'>): string[] => [...new Set(out.skipped.filter((k) => k.reason === 'locked').map((k) => targetOf(k.op)))];
