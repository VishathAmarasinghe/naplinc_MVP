import { DrawSlideArgsSchema, type DrawSlideArgs } from '@vb/schema';
import { withProjectLock } from '@vb/store';
import { commitDraft } from '../edit/commit.ts';
import { saveSlides, slideNumber } from '../edit/carousel.ts';
import { redrawSlide } from '../edit/redraw.ts';
import { styleSheetOf } from '../review/problems.ts';
import { NO_SHEET } from './restyle.ts';
import { textOutput, type AgentTool } from './types.ts';

/** Drawing costs a designer's whole turn, so one message gets this many. */
export const DRAWS_PER_MESSAGE = 2;

/** One slide drawn again or added by the design agent. It is saved at once, as a version of its own. */
export const drawSlideTool: AgentTool<DrawSlideArgs> = {
  name: 'draw_slide',
  description: `Have the designer draw one slide again, or add a new one, in the style of the carousel. No other slide changes. Use it for a new slide and for a change of the drawing or the layout; use apply_edit for words, sizes and colours, which is quicker and cheaper. It takes a few minutes and is saved at once. At most ${DRAWS_PER_MESSAGE} per message.`,
  schema: DrawSlideArgsSchema,
  label: (a, s) => (a.pageId ? `Drawing ${slideNumber(s.draft.design, a.pageId)} again` : 'Drawing a new slide'),
  async run(args, s) {
    if (s.polishing) return textOutput('Not now: finish the polish with apply_edit.');
    if ((s.draws ?? 0) >= DRAWS_PER_MESSAGE) return textOutput(`Not drawn: ${DRAWS_PER_MESSAGE} slides were drawn for this message already. Ask the user to send the rest as another message.`);
    const sheet = await styleSheetOf(s.rt, s.projectId, s.draft.design, s.draft.sheet);
    if (!sheet) return textOutput(NO_SHEET);
    // What this message changed so far is saved first: the new slide is drawn for the carousel as it is then.
    const pending = await commitDraft(s.rt, s.draft, { label: 'Chat edit' });
    if (pending) s.sink.emit({ type: 'ops_applied', result: pending, author: 'agent' });
    const base = s.draft.base;
    const r = await redrawSlide(s.rt, { projectId: s.projectId, runId: s.runId, design: base, sheet, args, message: s.message, platform: s.platform, budget: s.budget, emit: (e) => s.sink.emit(e) });
    if (!r.ok) return textOutput(`Not drawn: ${r.why}`);
    s.draws = (s.draws ?? 0) + 1;
    const label = args.pageId ? `${slideNumber(base, args.pageId)} drawn again` : `New slide after ${slideNumber(base, args.afterPageId!)}`;
    const saved = await withProjectLock(s.rt.store, s.projectId, async () => {
      // The user may have worked on the canvas in these minutes: their version wins, and the slide can be asked for again.
      if ((await s.rt.store.getProject(s.projectId)).head !== base.version) return null;
      return s.rt.store.saveVersion(s.projectId, r.design, { author: 'agent', label: label.charAt(0).toUpperCase() + label.slice(1) });
    });
    if (!saved) { s.draft.rebase(await s.rt.store.loadDesign(s.projectId)); return textOutput('Drawn, but not saved: the carousel was changed on the canvas meanwhile. Nothing of theirs was touched. Tell the user, and offer to draw it again.'); }
    await saveSlides(s.rt, s.projectId, r.slides);
    s.draft.rebase(await s.rt.store.loadDesign(s.projectId));
    s.sink.emit({ type: 'ops_applied', result: { version: saved.head, applied: [], skipped: [], entryId: null }, author: 'agent' });
    const png = await s.rt.store.readProjectFile(s.projectId, r.picture);
    return {
      text: [
        `${args.pageId ? 'Drawn again' : 'Added'} and saved: ${slideNumber(s.draft.design, r.pageId)} (${r.pageId}). Its picture is attached. The carousel has ${s.draft.design.pages.length} slides.`,
        r.blocked.length ? `Still wrong with it, fix it with apply_edit when you can:\n${r.blocked.map((b) => `- ${b}`).join('\n')}` : '', ...r.notes,
      ].filter(Boolean).join('\n'),
      image: png ? { png, detail: 'low', caption: r.pageId } : null, endTurn: false,
    };
  },
};
