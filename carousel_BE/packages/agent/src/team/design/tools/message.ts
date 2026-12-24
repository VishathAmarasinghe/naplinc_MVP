import { MessageContentArgsSchema, TEAM_LIMITS, type MessageContentArgs } from '@vb/schema';
import type { TeamTool } from '../../loop.ts';
import { isThin } from '../../messages.ts';
import { hasPart } from '../page.ts';
import { currentOf, forSlide, type DesignCtx, type DesignWork } from '../state.ts';
import { notYours } from './pages.ts';

/**
 * The designer writes to the content agent (plan A4). The message ends the designer's turn; code delivers it with the
 * page and the words, and the answer comes back as the next message. At most TEAM_LIMITS.exchanges per design.
 */
export function messageContentTool(ctx: DesignCtx): TeamTool<MessageContentArgs, DesignWork> {
  return {
    name: 'message_content',
    description: [
      `Write to the content agent, who owns the words and the facts, when a slide needs something only they can give: a shorter wording, a missing example or label, a clearer meaning, or which text may go. Not for layout problems: those are yours. At most ${TEAM_LIMITS.exchanges} conversations per design, the polish included. It ends your turn; the answer comes back as the next message.`,
      'The picture of the slide you name, the words not on it, the measured empty areas and the user\'s request are attached for you. Write as to a colleague who cannot see your screen: (1) what you are working on and what you see, (2) what the problem is, (3) what you already tried or why you chose this, (4) what you need, with its limits ("room for about 6 words per line"), (5) your own suggestion.',
      'Good: "The split shows one account on each side, but both sides look the same, so \'different\' is lost, and 488px in the middle is empty. Bigger dots did not help. I think each side needs a real example: can you give me 2 or 3 account types, about 6 words per line?"',
      'Too thin: "Can you make the text shorter?"',
    ].join('\n'),
    schema: MessageContentArgsSchema,
    label: () => 'Writing to the content agent',
    run: async ({ slideId, message, attachParts }, w) => {
      if (!w.conceptId) return { text: 'Plan the three directions first. You can write to the content agent while you draw.' };
      // Slides drawn at the same time share one storyline: changed by one, it would be wrong for the others.
      if (w.stage === 'slide') return { text: 'Not sent: while the slides are drawn at the same time the words stay as they are. Leave out an optional text or change the layout, and say in your review what the final review should ask for.' };
      const early = notYours(w, slideId);
      if (early) return { text: `Not sent: ${early}` };
      if (w.exchanges >= TEAM_LIMITS.exchanges) return { text: `Not sent: you had ${w.exchanges} conversations with the content agent for this look, which is the limit. Solve the slide with the words you have: leave out optional texts, change the layout, or go one size down.` };
      const text = message.trim();
      if (!text) return { text: 'Not sent: the message is empty.' };
      if (isThin(text) && !w.sentBack) {
        return { text: 'Not sent: this says too little for a colleague who cannot see your screen. Say what you see, what the problem is, what you tried, what you need with its limits, and your own suggestion; then send it again.', patch: { sentBack: true } };
      }
      const parts = [...new Set(attachParts.map((p) => p.trim()).filter(Boolean))];
      const unknown: string[] = [];
      for (const id of parts) if (!(await hasPart(forSlide(ctx, slideId), w, id))) unknown.push(id);
      if (unknown.length) return { text: `Not sent: ${currentOf(w, slideId) ? `there is no part ${unknown.join(', ')} on ${slideId}` : `${slideId} is not drawn yet, so it has no parts to attach`}. Use ids from the part list, or [] .` };
      const kept = parts.slice(0, TEAM_LIMITS.attachParts);
      return {
        text: `Sent${parts.length > kept.length ? ` with the first ${kept.length} parts` : ''}. The content agent's answer comes next.`,
        patch: { outbox: { text, slideId, parts: kept }, exchanges: w.exchanges + 1, sentBack: false }, end: true,
      };
    },
  };
}
