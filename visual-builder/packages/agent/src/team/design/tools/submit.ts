import { sideBySide } from '@vb/measure/node';
import { SubmitDesignArgsSchema, TEAM_LIMITS, type SubmitDesignArgs } from '@vb/schema';
import type { ImageRef } from '../../history.ts';
import type { TeamTool } from '../../loop.ts';
import { askForWords, versionDir } from '../page.ts';
import { versionOf, type DesignCtx, type DesignWork } from '../state.ts';
import { isWordLine } from '../gate.ts';
import { noReview } from './pages.ts';

/** The look before the first accepted submit needs a step to act on and one to submit again. */
const LOOK_MIN_STEPS = 2;

/**
 * The end of a draft: accepted, or refused with every reason. Once per draft, the first page that nothing blocks comes
 * back for one hard look next to the owner's reference posts; a large empty area is asked about once (plan A7).
 */
export function submitDesignTool(ctx: DesignCtx): TeamTool<SubmitDesignArgs, DesignWork> {
  return {
    name: 'submit_design',
    description: 'Say that the current version is finished. Only when you would post it as it is. It is refused while something blocks the page; the first time, you are also asked for one hard look at it.',
    schema: SubmitDesignArgsSchema,
    label: () => 'Finishing the page',
    run: async (args, w, { left }) => {
      const v = versionOf(w, w.current);
      if (!v) return { text: 'There is no page yet. Draw it first with draw_page.' };
      const early = noReview(args.review);
      if (early) return { text: early };
      const refused = w.refusedSubmits + 1;
      if (v.blocked.length) return { text: `Refused: version ${v.n} still has these problems.\n${v.blocked.map((b) => `- ${b}`).join('\n')}\nCorrect them with edit_page, or go back to a version that nothing blocks${w.versions.some((x) => !x.blocked.length) ? ` (${w.versions.filter((x) => !x.blocked.length).map((x) => x.n).join(', ')})` : ''}.${v.blocked.some(isWordLine) && askForWords(w) ? `\n${askForWords(w)}` : ''}`, patch: { refusedSubmits: refused } };
      const ask = w.exchanges < TEAM_LIMITS.exchanges ? ' If the space wants words the page does not have (an example, a short explanation), ask the content agent with message_content; never fill it with words of your own.' : '';
      const gap = v.gap && !w.gapAsked ? `${v.gap}. Use the space for the message: make the main visual or the words larger, or move the composition so the space is balanced.${ask} If it is deliberate, say why.` : '';
      if (!w.lookedAgain && left >= LOOK_MIN_STEPS) {
        const images: ImageRef[] = [];
        if (w.references.length) {
          const { rt, s } = ctx;
          const read = (f: string) => rt.store.readProjectFile(s.projectId, f);
          const pngs = await Promise.all([`${versionDir(w.conceptId!, v.n)}/page.png`, ...w.references].map(read));
          if (pngs.every(Boolean)) {
            const file = `${versionDir(w.conceptId!, v.n)}/compare.png`;
            await rt.store.writeProjectFile(s.projectId, file, sideBySide(pngs as Buffer[]));
            images.push({ file, detail: 'high', caption: `version ${v.n} (left) next to the reference posts` });
          }
        }
        return {
          text: [
            `Not yet: one hard look first.${images.length ? ' The picture shows your page on the left and the reference posts on the right: compare the level of craft, not colours, layout or words.' : ''}`,
            'Name the three things that most separate your page from work a demanding studio would post: the background, the main visual, the type, the use of space, or the finish. Then fix them with edit_page, or with draw_page when the composition itself is the problem.',
            ...(gap ? [`Also: ${gap}`] : []),
            'Submit again when nothing you can still do would make the page clearly better, and say what you changed.',
          ].join('\n\n'),
          images, patch: { lookedAgain: true, refusedSubmits: refused, ...(gap ? { gapAsked: true } : {}) },
        };
      }
      if (gap) return { text: `Not yet: ${gap} Then submit again.`, patch: { gapAsked: true, refusedSubmits: refused } };
      return { text: `Accepted: version ${v.n}.`, patch: { submitted: true, lastReview: args.review.trim() }, end: true };
    },
  };
}
