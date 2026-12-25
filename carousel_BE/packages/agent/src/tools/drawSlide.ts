import { DrawSlideArgsSchema, type DrawSlideArgs } from '@vb/schema';
import { withProjectLock } from '@vb/store';
import { commitDraft } from '../edit/commit.ts';
import { changeEvent } from '../chat/conversations.ts';
import { isStepIn, readSlides, slideNumber, slidesJson } from '../edit/carousel.ts';
import { placeSlide } from '../edit/placeSlide.ts';
import { sheetFor } from '../edit/madeSheet.ts';
import { redrawSlide } from '../edit/redraw.ts';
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
    const sheet = await sheetFor(s.rt, s.projectId, s.draft.design, s.draft.sheet);
    if (!sheet) return textOutput('The style of this carousel cannot be read, so no slide can be drawn for it. Use apply_edit.');
    const before = s.draft.base;
    // What this message changed so far is saved first: the new slide is drawn for the carousel as it is then.
    const pending = await commitDraft(s.rt, s.draft, { label: 'Chat edit' });
    if (pending) s.sink.emit(changeEvent(pending, 'Chat edit', before));
    const base = s.draft.base;
    const r = await redrawSlide(s.rt, { projectId: s.projectId, runId: s.runId, design: base, sheet, args, message: s.message, platform: s.platform, budget: s.budget, emit: (e) => s.sink.emit(e) });
    if (!r.ok) return textOutput(`Not drawn: ${r.why}`);
    s.draws = (s.draws ?? 0) + 1;
    const said = args.pageId ? `${slideNumber(base, args.pageId)} drawn again` : `New slide after ${slideNumber(base, args.afterPageId!)}`;
    const label = said.charAt(0).toUpperCase() + said.slice(1);
    const saved = await withProjectLock(s.rt.store, s.projectId, async () => {
      const { store } = s.rt;
      const styles = { styles: JSON.stringify(sheet, null, 2) };
      if ((await store.getProject(s.projectId)).head === base.version) return store.saveVersion(s.projectId, r.design, { author: 'agent', label, sides: { slides: slidesJson(r.slides), ...styles } });
      // The user worked on the canvas in these minutes. Everything of theirs stays; the slide goes in unless they changed it.
      const [now, slides] = await Promise.all([store.loadDesign(s.projectId), readSlides(s.rt, s.projectId)]);
      const design = placeSlide({ base, now, drawn: r.design, pageId: r.pageId, afterPageId: args.afterPageId, isStep: isStepIn(r.slides) });
      if (!design) return null;
      return store.saveVersion(s.projectId, design, { author: 'agent', label, sides: { slides: slidesJson({ ...slides, [r.pageId]: r.slides[r.pageId]! }), ...((await store.readSide(s.projectId, 'styles')) ? {} : styles) } });
    });
    if (!saved) { s.draft.rebase(await s.rt.store.loadDesign(s.projectId)); return textOutput('Drawn, but not saved: the user changed or removed this slide on the canvas meanwhile. Nothing of theirs was touched. Tell them, and offer to draw it again.'); }
    s.draft.rebase(await s.rt.store.loadDesign(s.projectId));
    s.sink.emit(changeEvent({ version: saved.head, applied: [], skipped: [], entryId: null }, label));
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
