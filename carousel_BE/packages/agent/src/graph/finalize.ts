import { withProjectLock } from '@vb/store';
import type { RunEvent } from '@vb/schema';
import type { Runtime } from '../runtime.ts';
import type { GraphUpdate } from './state.ts';
import type { GraphState } from './types.ts';
import { CONCEPT_FILE, STYLE_FILE } from '../review/problems.ts';

/** Saves the chosen concept as a new version of the project's design and tells the canvas. */
export async function finalizeNode(rt: Runtime, s: GraphState, emit: (e: RunEvent) => void): Promise<GraphUpdate> {
  const id = s.chosenConceptId;
  const b = id ? s.branches[id] : undefined;
  if (!id || !b?.design) {
    const message = id ? `concept ${id} has no design to save` : 'no concept was ready to save';
    emit({ type: 'error', error: { node: 'finalize', message, retryable: false } });
    return { errors: [{ node: 'finalize', message, retryable: false }] };
  }
  const meta = await withProjectLock(rt.store, s.projectId, () =>
    rt.store.saveVersion(s.projectId, b.design!, { author: 'agent', label: `Concept ${id}: ${b.concept.idea}` }));
  // Later edits judge the page by its family (a big statement may keep its space).
  const { direction, idea, headline, strategy } = b.concept;
  const saved = { id, ...(direction ? { family: direction.family, theme: direction.theme } : {}), strategy, idea, headline };
  await rt.store.writeProjectFile(s.projectId, CONCEPT_FILE, JSON.stringify(saved, null, 2));
  // Later edits hold every slide to the style sheet of the carousel.
  if (b.concept.style) await rt.store.writeProjectFile(s.projectId, STYLE_FILE, JSON.stringify(b.concept.style, null, 2));
  emit({ type: 'ops_applied', result: { version: meta.head, applied: [], skipped: [], entryId: null }, author: 'agent' });
  // What the build could not do (pages left out, a carousel kept as its cover) is told, not left in the state.
  emit({ type: 'message_delta', text: `Saved the carousel: ${b.design.pages.length} slides (version ${meta.head}).${b.reason ? ` Note: ${b.reason}.` : ''} Ask me for any changes.` });
  return {};
}
