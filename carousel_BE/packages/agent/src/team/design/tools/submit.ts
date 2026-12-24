import { SubmitDesignArgsSchema, TEAM_LIMITS, type SubmitDesignArgs } from '@vb/schema';
import type { ImageRef } from '../../history.ts';
import type { TeamTool, ToolAnswer } from '../../loop.ts';
import { isWordLine } from '../gate.ts';
import { askForWords, judgedAgain } from '../page.ts';
import { currentOf, type DesignCtx, type DesignWork } from '../state.ts';
import { carouselPicture, versionsKey } from './carousel.ts';
import { noReview } from './pages.ts';

/** The look before the first accepted submit needs a step to act on and one to submit again. */
const LOOK_MIN_STEPS = 2;

/**
 * The end of a stage: accepted, or refused with every reason, for every slide of it. Once per look, the first slides that
 * nothing blocks come back for one hard look; a large empty area is asked about once per slide (plan A7). In the final
 * review, slides changed since they were last seen together are shown together first.
 */
export function submitDesignTool(ctx: DesignCtx): TeamTool<SubmitDesignArgs, DesignWork> {
  return {
    name: 'submit_design',
    description: 'Say that every slide of your task is finished. Only when you would post them as they are. It is refused while something blocks a slide; the first time, you are also asked for one hard look.',
    schema: SubmitDesignArgsSchema,
    label: () => 'Finishing the slides',
    run: async (args, before, { left }) => {
      if (!before.conceptId) return { text: 'Plan the three directions first, with plan_directions.' };
      const missing = before.slides.filter((id) => !currentOf(before, id));
      if (missing.length) return { text: `Not yet: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not drawn yet. Draw ${missing.length === 1 ? 'it' : 'them'} with draw_page.` };
      const early = noReview(args.review);
      if (early) return { text: early };
      // Judged now: words that changed after a slide was drawn may no longer be the ones on it.
      const w: DesignWork = { ...before, versions: await judgedAgain(ctx, before) };
      const now = w.slides.map((id) => currentOf(w, id)!);
      const patch: Partial<DesignWork> = { versions: w.versions, refusedSubmits: w.refusedSubmits + 1 };
      const back = (text: string, more: Partial<DesignWork> = {}, images?: ImageRef[]): ToolAnswer<DesignWork> => ({ text, patch: { ...patch, ...more }, ...(images?.length ? { images } : {}) });

      const blocked = now.filter((v) => v.blocked.length);
      if (blocked.length) {
        return back([
          'Refused: these problems are left.', ...blocked.map((v) => {
            const clean = w.versions.filter((x) => x.slideId === v.slideId && !x.blocked.length).map((x) => x.n);
            return `${v.slideId}, version ${v.n}:\n${v.blocked.map((b) => `- ${b}`).join('\n')}${clean.length ? `\n(nothing blocks version ${clean.join(', ')})` : ''}`;
          }),
          'Correct them with edit_page, or go back to a version that nothing blocks.', blocked.some((v) => v.blocked.some(isWordLine)) ? askForWords(w) : '',
        ].filter(Boolean).join('\n'));
      }
      const gaps = now.filter((v) => v.gap && !w.gapAsked.includes(v.slideId));
      const ask = w.stage !== 'slide' && w.exchanges < TEAM_LIMITS.exchanges ? ' If the space wants words the slide does not have, ask the content agent with message_content; never fill it with words of your own.' : '';
      const gap = gaps.length ? `${gaps.map((v) => `${v.slideId}: ${v.gap}`).join('. ')}. Use the space for the message: make the main visual or the words larger, or move the composition so the space is balanced.${ask} If it is deliberate, say why.` : '';
      const asked = gaps.length ? { gapAsked: [...w.gapAsked, ...gaps.map((v) => v.slideId)] } : {};
      if (w.stage === 'polish' && w.seen !== versionsKey(w) && left >= LOOK_MIN_STEPS) {
        return back(`Not yet: slides changed since you last saw them all together. Here they are. If they still belong together, submit again.${gap ? ` Also: ${gap}` : ''}`, { ...asked, seen: versionsKey(w) }, [await carouselPicture(ctx, w)]);
      }
      if (!w.lookedAgain && left >= LOOK_MIN_STEPS) {
        return back([
          'Not yet: one hard look first.',
          `Name the three things that most separate ${w.slides.length > 1 ? 'your slides' : 'your slide'} from work a demanding studio would post: the background, the main visual, the type, the use of space, the finish${w.slides.length > 1 ? ', or how the slides belong together' : ', or how it fits the slides beside it'}. Then fix them with edit_page, or with draw_page when the composition itself is the problem.`,
          ...(gap ? [`Also: ${gap}`] : []),
          'Submit again when nothing you can still do would make them clearly better, and say what you changed.',
        ].join('\n\n'), { ...asked, lookedAgain: true }, w.slides.length > 1 ? [await carouselPicture(ctx, w)] : []);
      }
      if (gap) return back(`Not yet: ${gap} Then submit again.`, asked);
      return { text: `Accepted: ${now.map((v) => `${v.slideId} version ${v.n}`).join(', ')}.`, patch: { versions: w.versions, submitted: true, lastReview: args.review.trim() }, end: true };
    },
  };
}
