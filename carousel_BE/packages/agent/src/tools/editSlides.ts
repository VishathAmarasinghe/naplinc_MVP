import { describeSkipped, numberOps, orderOps } from '@vb/ops';
import { EditSlidesArgsSchema, MIN_SLIDES, type EditSlidesArgs } from '@vb/schema';
import { isStepIn, readSlides, slideNumber, textsOf } from '../edit/carousel.ts';
import { askedFor, openedLine } from './asked.ts';
import { textOutput, type AgentTool } from './types.ts';

/** Words that may speak of an order or a count, which only a reader can put right. */
const SPEAKS_OF_ORDER = /\b(first|second|third|fourth|fifth|next|last|previous|then|above|below|before|after|one|two|three|four|five|six|seven|eight|nine|ten|\d+\s+(steps?|ways?|mistakes?|reasons?|rules?|tips?|things?|points?|slides?))\b/i;
const SHOWN_MAX = 8;

/** Moves, swaps and deletes slides. The cover stays first and the closing last; page and step numbers follow by code. */
export const editSlidesTool: AgentTool<EditSlidesArgs> = {
  name: 'edit_slides',
  description: 'Move, swap or delete whole slides. Page numbers and step numbers are put right by code. The cover stays first and the closing stays last. Changes run in the order given.',
  schema: EditSlidesArgsSchema,
  label: (a) => a.summary || 'Changing the order of the slides',
  async run({ changes, asked }, s) {
    const before = s.draft.design;
    const [cover, closing] = [before.pages[0]!.id, before.pages.at(-1)!.id];
    let order = before.pages.map((p) => p.id);
    const gone: string[] = [];
    const refuse = (why: string) => textOutput(`Nothing was changed: ${why}`);
    for (const c of changes) {
      const named = [c.pageId, ...(c.op === 'swap' ? [c.withPageId] : c.op === 'move' ? [c.afterPageId] : [])];
      const unknown = named.find((id) => !order.includes(id));
      if (unknown) return refuse(`there is no slide "${unknown}". The slides are ${order.join(', ')}.`);
      const fixed = (c.op === 'swap' ? named : [c.pageId]).find((id) => id === cover || id === closing);
      if (fixed) return refuse(`${fixed} is the ${fixed === cover ? 'cover' : 'closing'}, which stays where it is. To change what it says, edit it or draw it again.`);
      if (c.op === 'move') {
        if (c.afterPageId === closing) return refuse('no slide comes after the closing.');
        if (c.afterPageId === c.pageId) continue;
        order = order.filter((id) => id !== c.pageId);
        order.splice(order.indexOf(c.afterPageId) + 1, 0, c.pageId);
      } else if (c.op === 'swap') order = order.map((id) => (id === c.pageId ? c.withPageId : id === c.withPageId ? c.pageId : id));
      else { order = order.filter((id) => id !== c.pageId); gone.push(c.pageId); }
    }
    if (order.length < MIN_SLIDES && gone.length) return refuse(`a carousel has at least ${MIN_SLIDES} slides.`);
    const snap = s.draft.snapshot();
    const wish = askedFor(asked, s.message);
    const deleted = s.draft.apply(gone.map((pageId) => ({ op: 'deletePage' as const, pageId })), wish.asked ? () => true : undefined);
    if (deleted.skipped.length) {
      s.draft.restore(snap);
      return refuse(`${deleted.skipped.map((k) => describeSkipped(k, before)).join('; ')}. ${wish.asked ? 'Ask them to open the lock of that part first.' : `${wish.note} The user edited that slide by hand. When their message asks to delete this slide, quote those words in "asked"; otherwise ask them.`.trim()}`);
    }
    s.draft.apply(orderOps(before.pages.map((p) => p.id).filter((id) => !gone.includes(id)), order));
    const numbers = s.draft.apply(numberOps(before, s.draft.design, isStepIn(await readSlides(s.rt, s.projectId))));
    s.skipped.push(...numbers.skipped);
    const now = s.draft.design;
    const speak = now.pages.flatMap((p) => textsOf(p).filter((t) => SPEAKS_OF_ORDER.test(t.text)).map((t) => `- ${p.id} ${t.id}: "${t.text}"`)).slice(0, SHOWN_MAX);
    return textOutput([
      `The slides are now: ${now.pages.map((p) => `${slideNumber(now, p.id)} ${p.id}`).join(', ')}.${numbers.applied.length ? ` Numbers put right: ${numbers.applied.length}.` : ''}`,
      openedLine(deleted),
      numbers.skipped.length ? `Numbers the user edited by hand were left: ${numbers.skipped.map((k) => ('id' in k.op ? k.op.id : '')).join(', ')}.` : '',
      speak.length ? `These words may speak of the old order or number of slides. Read them, and change only what is wrong now:\n${speak.join('\n')}` : '',
    ].filter(Boolean).join('\n'));
  },
};
