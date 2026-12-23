import { interrupt } from '@langchain/langgraph';
import { parseNumbers, sameNumber } from '@vb/checks';
import type { Brief, Concept, CopySheet, Design, Source } from '@vb/schema';
import type { Runtime } from '../runtime.ts';
import { editProblem, type CopyEdit } from '../team/copy.ts';
import { designHash } from './designHash.ts';
import type { GraphUpdate } from './state.ts';
import { SHOWN_STATUSES, type GraphState } from './types.ts';

export type InterruptKind = 'question' | 'approve_brief' | 'approve_copy' | 'pick_concept';

export type ResumeValue =
  | { kind: 'question'; answer: string | null }
  | { kind: 'approve_brief'; brief: Pick<Brief, 'audience' | 'coreMessage'>; facts: { id: string; approved: boolean; claim: string }[] }
  /**
   * Two agents: the words card. `version` is the one the user read; `edits` are their own words, by text id. "change" sends
   * the comment back to the content agent.
   */
  | { kind: 'approve_copy'; action: 'approve'; version: number; edits: CopyEdit[] }
  | { kind: 'approve_copy'; action: 'change'; version: number; edits: CopyEdit[]; comment: string }
  /** `designHash`: the fingerprint of the design the user previewed; refused when the concept's design is another one. */
  | { kind: 'pick_concept'; action: 'pick'; conceptId: string; designHash?: string }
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

const DEFAULT_LABEL: Record<Source['kind'], string> = { notes: 'Your notes', idea: 'Your idea', link: 'Linked page' };
export const sourceLabel = (s: Source) => s.label ?? (s.kind === 'link' ? s.publisher ?? s.title ?? DEFAULT_LABEL.link : DEFAULT_LABEL[s.kind]);
/**
 * The concept's screenshot. Concept ids start at c1 again in every run of a project, so the address carries the design's
 * fingerprint: without it the browser kept showing an earlier run's picture for the same id, and "Use this" looked as if
 * it saved another concept.
 */
export const thumbnailUrl = (projectId: string, conceptId: string, design: Design) =>
  `/files/projects/${projectId}/concepts/${conceptId}/render.png?v=${designHash(design).slice(0, 12)}`;

export function questionPayload(s: GraphState) {
  return { question: s.brief!.missing!.question, reason: s.brief!.missing!.reason };
}

export function approveBriefPayload(s: GraphState) {
  return {
    brief: s.brief, facts: s.facts, conflicts: s.conflicts, dropped: s.dropped,
    sources: s.sources.map((src) => ({ id: src.id, label: sourceLabel(src), publisher: src.publisher ?? null, url: src.url ?? null })),
  };
}

/** The concept's art direction in one line for the picker: "family · theme · bold move" (vb4 P2.1); null for a v3 concept. */
export function directionLine(c: Concept): string | null {
  const d = c.direction;
  return d ? `${d.family} · ${d.theme} · ${d.boldMove}` : null;
}

export function pickConceptPayload(s: GraphState) {
  return {
    concepts: s.concepts.map((c) => {
      const b = s.branches[c.id];
      return {
        id: c.id, idea: c.idea, strategy: c.strategy, ...(directionLine(c) ? { direction: directionLine(c)! } : {}), status: b?.status ?? 'running', rounds: b?.rounds ?? 0,
        thumbnail: b?.design ? thumbnailUrl(s.projectId, c.id, b.design) : '', ...(b?.reason ? { reason: b.reason } : {}),
      };
    }),
  };
}

// Interrupt nodes. In batch mode they answer for the user; otherwise interrupt() is their first call (the node runs
// again from the top on resume, so nothing with side effects comes before it).

export async function askQuestionNode(s: GraphState): Promise<GraphUpdate> {
  if (s.mode === 'batch') return { answer: s.scenarioAnswer ?? null };
  const v = interrupt<InterruptValue, ResumeValue>({ kind: 'question', data: questionPayload(s) });
  return { answer: v.kind === 'question' && v.answer?.trim() ? v.answer.trim() : null };
}

export function approveBriefNode(rt: Runtime) {
  return async (s: GraphState): Promise<GraphUpdate> => {
    if (s.mode === 'batch') return {};
    const v = interrupt<InterruptValue, ResumeValue>({ kind: 'approve_brief', data: approveBriefPayload(s) });
    if (v.kind !== 'approve_brief') return {};
    const brief: Brief = { ...s.brief!, audience: v.brief.audience.trim() || s.brief!.audience, coreMessage: v.brief.coreMessage.trim() || s.brief!.coreMessage };
    const edits = new Map(v.facts.map((f) => [f.id, f]));
    const facts = s.facts.map((f) => {
      const e = edits.get(f.id);
      return e ? { ...f, approved: e.approved, claim: e.claim.trim() || f.claim } : f;
    });
    await rt.store.writeProjectFile(s.projectId, 'source/brief.json', JSON.stringify(brief, null, 2));
    await rt.store.writeProjectFile(s.projectId, 'source/facts.json', JSON.stringify({ facts, dropped: s.dropped, conflicts: s.conflicts }, null, 2));
    return { brief, facts };
  };
}

export async function pickConceptNode(s: GraphState): Promise<GraphUpdate> {
  if (s.mode === 'batch') {
    const ids = s.concepts.filter((c) => SHOWN_STATUSES.includes(s.branches[c.id]?.status ?? 'running')).map((c) => c.id);
    return { chosenConceptIds: ids, chosenConceptId: ids[0], pickAction: 'pick' };
  }
  const v = interrupt<InterruptValue, ResumeValue>({ kind: 'pick_concept', data: pickConceptPayload(s) });
  if (v.kind !== 'pick_concept') return {};
  if (v.action === 'more') {
    const shown = s.concepts.map((c) => c.idea).filter((i) => !s.excludeIdeas.includes(i));
    return { pickAction: 'more', excludeIdeas: [...s.excludeIdeas, ...shown] };
  }
  return { pickAction: 'pick', chosenConceptId: v.conceptId };
}

/** Checks a resume against the interrupt the run waits on, before the graph sees it. */
export function validateResume(s: GraphState & { copy?: CopySheet }, waiting: InterruptKind | null, value: ResumeValue): void {
  if (waiting !== value.kind) throw new ResumeError(409, { error: 'not_waiting_for_that', waiting });
  if (value.kind === 'approve_brief') {
    for (const edit of value.facts) {
      const fact = s.facts.find((f) => f.id === edit.id);
      if (!fact) throw new ResumeError(400, { error: 'unknown_fact', factId: edit.id });
      if (edit.claim.trim() === fact.claim) continue;
      const inQuote = parseNumbers(fact.quote);
      if (!parseNumbers(edit.claim).every((n) => inQuote.some((q) => sameNumber(n, q)))) {
        throw new ResumeError(400, { error: 'claim_number_not_in_quote', factId: edit.id });
      }
    }
  }
  if (value.kind === 'approve_copy') {
    if (value.version !== s.copy!.version) throw new ResumeError(409, { error: 'copy_changed', version: s.copy!.version });
    const problem = editProblem(s.copy!, value.edits);
    if (problem) throw new ResumeError(400, problem);
    if (value.action === 'change' && !value.comment.trim()) throw new ResumeError(400, { error: 'empty_comment' });
  }
  if (value.kind === 'pick_concept' && value.action === 'pick') {
    const b = s.branches[value.conceptId];
    if (!b?.design || b.status === 'failed') throw new ResumeError(400, { error: 'concept_not_ready', conceptId: value.conceptId });
    if (value.designHash && value.designHash !== designHash(b.design)) throw new ResumeError(409, { error: 'concept_changed', conceptId: value.conceptId });
  }
}
