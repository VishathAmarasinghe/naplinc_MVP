import { join } from 'node:path';
import { loadLibrary, pickLibrary } from '@vb/library';
import type { GraphState } from '../graph/types.ts';
import type { Runtime } from '../runtime.ts';

/** A stable seed per run, so a resumed run picks the same items. */
export function seedOf(runId: string): number {
  let h = 2166136261;
  for (const ch of runId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Library items for the concepts prompt (none when references are off or the library is empty). */
export async function pickLibraryNode(rt: Runtime, s: GraphState): Promise<Partial<GraphState>> {
  const enabled = s.references !== 'off';
  const items = enabled ? await loadLibrary(join(rt.workspace, 'library')).catch(() => []) : [];
  const library = pickLibrary(items, { format: s.input.format, topicTags: s.brief?.topicTags ?? [], enabled, seed: seedOf(s.runId) });
  return { library };
}
