import { interrupt } from '@langchain/langgraph';
import type { Concept, Design, Source, Storyline } from '@vb/schema';
import { editProblem, type CopyEdit } from '../team/copy.ts';
import { wholeWords } from '../team/storyline.ts';
import { versionDir } from '../team/design/page.ts';
import { designHash } from './designHash.ts';
import type { GraphUpdate } from './state.ts';
import { SHOWN_STATUSES, type GraphState } from './types.ts';

export type InterruptKind = 'question' | 'approve_copy' | 'pick_concept';

export type ResumeValue =
  | { kind: 'question'; answer: string | null }
  /**
   * The words card. `version` is the one the user read; `edits` are their own words, by text id. "change" sends
   * the comment back to the content agent.
   */
  | { kind: 'approve_copy'; action: 'approve'; version: number; edits: CopyEdit[] }
  | { kind: 'approve_copy'; action: 'change'; version: number; edits: CopyEdit[]; comment: string }
  /** `designHash`: the fingerprint of the design the user previewed; refused when the concept's design is another one. */
  | { kind: 'pick_concept'; action: 'pick'; conceptId: string; designHash?: string }
  /** The slides of one look with the cover of another: the look of the slides leads, the cover is redrawn to match it. */
  | { kind: 'pick_concept'; action: 'mix'; conceptId: string; coverOf: string }
  | { kind: 'pick_concept'; action: 'more' };

/** What interrupt() carries: the kind and the data the UI shows. */
export type InterruptValue = { kind: InterruptKind; data: unknown };

/** A resume the server refuses: `status` is the HTTP status, `body` the JSON answer. */
export class ResumeError extends Error {
  constructor(readonly status: 400 | 404 | 409, readonly body: { error: string; [k: string]: unknown }) {
    super(body.error);
    this.name = 'ResumeError';
  }
}

const DEFAULT_LABEL: Record<Source['kind'], string> = { notes: 'Your notes', idea: 'Your idea', link: 'Linked page', file: 'Your file', web: 'Web page' };
export const sourceLabel = (s: Source) => s.label ?? (s.kind === 'link' || s.kind === 'web' ? s.publisher ?? s.title ?? DEFAULT_LABEL[s.kind] : DEFAULT_LABEL[s.kind]);
/**
 * The concept's screenshot. Concept ids start at c1 again in every run of a project, so the address carries the design's
 * fingerprint: without it the browser kept showing an earlier run's picture for the same id, and "Use this" looked as if
 * it saved another concept.
 */
export const thumbnailUrl = (projectId: string, conceptId: string, design: Design) =>
  `/files/projects/${projectId}/concepts/${conceptId}/render.png?v=${designHash(design).slice(0, 12)}`;

/** The concept's art direction in one line for the picker: "family · theme · bold move" (vb4 P2.1); null for a v3 concept. */
export function directionLine(c: Concept): string | null {
  const d = c.direction;
  return d ? `${d.family} · ${d.theme} · ${d.boldMove}` : null;
}

/** The pictures of the slides a look has so far, by slide id. The carousel is finished in them. */
function slidePictures(s: PickState, conceptId: string): Record<string, string> {
  const used = s.drafts?.[conceptId]?.used ?? {};
  const design = s.branches[conceptId]?.design;
  return Object.fromEntries((s.storyline?.slides ?? []).flatMap((x, i) => (used[x.id] && design
    ? [[x.id, `/files/projects/${s.projectId}/${versionDir(conceptId, i, used[x.id]!)}/page.png?v=${designHash(design).slice(0, 12)}`]] : [])));
}
type PickState = GraphState & { storyline?: Storyline | null; drafts?: Record<string, { used: Record<string, number> }> };

export function pickConceptPayload(s: PickState) {
  return {
    /** Every slide the carousel will have, in order. */
    slides: (s.storyline?.slides ?? []).map((x) => ({ id: x.id, title: x.title.text })),
    concepts: s.concepts.map((c) => {
      const b = s.branches[c.id];
      return {
        id: c.id, idea: c.idea, strategy: c.strategy, ...(directionLine(c) ? { direction: directionLine(c)! } : {}), status: b?.status ?? 'running', pictures: slidePictures(s, c.id),
        thumbnail: b?.design ? thumbnailUrl(s.projectId, c.id, b.design) : '', ...(b?.reason ? { reason: b.reason } : {}),
      };
    }),
  };
}

// Interrupt nodes. In batch mode they answer for the user; otherwise interrupt() is their first call (the node runs
// again from the top on resume, so nothing with side effects comes before it).

export async function pickConceptNode(s: GraphState): Promise<GraphUpdate> {
  if (s.mode === 'batch') {
    const ids = s.concepts.filter((c) => SHOWN_STATUSES.includes(s.branches[c.id]?.status ?? 'running')).map((c) => c.id);
    // The first that nothing blocks, or the first there is.
    return { chosenConceptIds: ids, chosenConceptId: ids.find((id) => s.branches[id]!.status === 'ready') ?? ids[0], pickAction: 'pick' };
  }
  const v = interrupt<InterruptValue, ResumeValue>({ kind: 'pick_concept', data: pickConceptPayload(s) });
  if (v.kind !== 'pick_concept') return {};
  if (v.action === 'more') {
    const shown = s.concepts.map((c) => c.idea).filter((i) => !s.excludeIdeas.includes(i));
    return { pickAction: 'more', excludeIdeas: [...s.excludeIdeas, ...shown] };
  }
  return { pickAction: 'pick', chosenConceptId: v.conceptId, ...(v.action === 'mix' ? { coverOf: v.coverOf } : {}) };
}

/** Checks a resume against the interrupt the run waits on, before the graph sees it. */
export function validateResume(s: GraphState & { storyline?: Storyline }, waiting: InterruptKind | null, value: ResumeValue): void {
  if (waiting !== value.kind) throw new ResumeError(409, { error: 'not_waiting_for_that', waiting });
  if (value.kind === 'approve_copy') {
    if (value.version !== s.storyline!.version) throw new ResumeError(409, { error: 'copy_changed', version: s.storyline!.version });
    const problem = editProblem(wholeWords(s.storyline!), value.edits);
    if (problem) throw new ResumeError(400, problem);
    if (value.action === 'change' && !value.comment.trim()) throw new ResumeError(400, { error: 'empty_comment' });
  }
  if (value.kind === 'pick_concept' && value.action === 'mix') {
    for (const id of [value.conceptId, value.coverOf]) {
      const b = s.branches[id];
      if (!b?.design || b.status === 'failed') throw new ResumeError(400, { error: 'concept_not_ready', conceptId: id });
    }
    if (value.conceptId === value.coverOf) throw new ResumeError(400, { error: 'same_concept', conceptId: value.conceptId });
  }
  if (value.kind === 'pick_concept' && value.action === 'pick') {
    const b = s.branches[value.conceptId];
    if (!b?.design || b.status === 'failed') throw new ResumeError(400, { error: 'concept_not_ready', conceptId: value.conceptId });
    if (value.designHash && value.designHash !== designHash(b.design)) throw new ResumeError(409, { error: 'concept_changed', conceptId: value.conceptId });
  }
}
