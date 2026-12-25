import { brandKit, withProjectLock } from '@vb/store';
import { firstBrand, NO_WORDS, type RunEvent } from '@vb/schema';
import { lockChoices, rememberLook } from '../look.ts';
import type { Runtime } from '../runtime.ts';
import type { GraphUpdate } from './state.ts';
import type { GraphState } from './types.ts';
import type { Storyline } from '@vb/schema';
import { changeEvent } from '../chat/conversations.ts';
import { slidesJson } from '../edit/carousel.ts';
import { CONCEPT_FILE } from '../review/problems.ts';

/** Saves the chosen concept as a new version of the project's design and tells the canvas. */
export async function finalizeNode(rt: Runtime, s: GraphState, emit: (e: RunEvent) => void): Promise<GraphUpdate> {
  const id = s.chosenConceptId;
  const b = id ? s.branches[id] : undefined;
  if (!id || !b?.design) {
    const message = id ? `concept ${id} has no design to save` : 'no concept was ready to save';
    emit({ type: 'error', error: { node: 'finalize', message, retryable: false } });
    return { errors: [{ node: 'finalize', message, retryable: false }] };
  }
  const { style } = b.concept;
  const { storyline } = s as GraphState & { storyline?: Storyline };
  // Later edits hold every slide to the style sheet of the carousel.
  const slides = storyline ? Object.fromEntries(b.design.pages.flatMap((p, i) => {
    const slide = storyline.slides[i];
    return slide ? [[p.id, { slide, plan: style?.slides.find((x) => x.slideId === slide.id) ?? null }]] : [];
  })) : {};
  const sides = { slides: slidesJson(slides), ...(style ? { styles: JSON.stringify(style, null, 2) } : {}) };
  const own = await brandKit(rt.store, firstBrand(rt.brand)).read().catch(() => ({ words: NO_WORDS, former: [] }));
  const design = lockChoices(b.design, s.input.look, own);
  const meta = await withProjectLock(rt.store, s.projectId, () =>
    rt.store.saveVersion(s.projectId, design, { author: 'agent', label: `Concept ${id}: ${b.concept.idea}`, sides }));
  // Later edits judge the page by its family (a big statement may keep its space).
  const { direction, idea, headline, strategy, mainVisual, style: _style, ...rest } = b.concept;
  const saved = { id, ...(direction ? { family: direction.family, theme: direction.theme } : {}), strategy, idea, headline, ...(mainVisual ? { mainVisual } : {}), ...(style ? { concept: { ...rest, direction, idea, headline, strategy, mainVisual } } : {}) };
  await rt.store.writeProjectFile(s.projectId, CONCEPT_FILE, JSON.stringify(saved, null, 2));
  await rememberLook(rt, s.projectId, b.concept).catch((e: Error) => console.warn(`[look] not remembered: ${e.message}`));
  emit(changeEvent({ version: meta.head, applied: [], skipped: [], entryId: null }, `The carousel in ${b.design.pages.length} slides`));
  // What the build could not do (pages left out, a carousel kept as its cover) is told, not left in the state.
  emit({ type: 'message_delta', text: `Saved the carousel: ${b.design.pages.length} slides (version ${meta.head}).${b.reason ? ` Note: ${b.reason}.` : ''} Ask me for any changes.` });
  return {};
}
