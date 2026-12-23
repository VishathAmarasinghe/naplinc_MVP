import { z } from 'zod';

/**
 * runs/<runId>/metrics.json (vb4 PLAN P0.3): where the time and money of one generation run went. Written by
 * writeRunMetrics in @vb/agent at every stop of the run (an interrupt, the end, a failure), so a run waiting on the
 * user already has one. Times are milliseconds; "from Continue" starts when the approved brief moves on to the
 * library and concepts (the user's "Continue"; in batch mode the same step, with no wait).
 */
const ms = z.number().min(0);
const msOrNull = ms.nullable();
const count = z.number().int().min(0);
const tokens = { inputTokens: count, cachedInputTokens: count, outputTokens: count };
/** cachedCalls: answered attempts that read part of their prompt from the provider's cache (vb4 P1.4; 0 in older files). */
const calls = { calls: count, attempts: count, retries: count, timeouts: count, repairs: count, cachedCalls: count.default(0) };

export const NodeTimingSchema = z.object({ node: z.string(), branch: z.string().optional(), count, ms, maxMs: ms }).strict();
export const ModelNodeStatsSchema = z.object({ node: z.string(), ...calls, ...tokens, usd: z.number().min(0), ms, maxMs: ms }).strict();

export const BranchMetricsSchema = z.object({
  conceptId: z.string(),
  status: z.string(),
  /** Fix rounds done (0 … MAX_FIX_ROUNDS). */
  rounds: count,
  /** Rounds drawn and checked, the first draft included (rounds/<R>/ on disk; a carousel continues the numbering). */
  attempts: count,
  fellBack: z.boolean(),
  /** From Continue to the concept shown in the picker; null when it never was. */
  readyMs: msOrNull,
  /** From the branch's first step to the concept shown: the branch's own wall time. */
  draftMs: msOrNull,
  checkErrors: z.array(z.object({ round: count, errors: count, warnings: count, byCheck: z.record(count) }).strict()),
  reviews: z.array(z.object({ round: count, passed: z.boolean(), scores: z.record(z.number()), average: z.number().nullable() }).strict()),
}).strict();

/** Two agents: how one draft went, with its polish (docs/two-agent-plan.md, phase 3). */
export const DraftMetricsSchema = z.object({
  conceptId: z.string(),
  /** Pages drawn whole, and versions made by an edit, drafts and polish together. */
  draws: count, edits: count,
  /** Conversations of the designer with the content agent, and messages between them. */
  exchanges: count, messages: count,
  /** Approved texts this draft's words differ in at the end. */
  wordsChanged: count,
  /** Submits that came back: blocked, a gap asked about, or the hard look. */
  refusedSubmits: count,
  submitted: z.boolean(),
  /** Why the draft ended: done (submitted), steps, time, cost or error. */
  stopped: z.string(),
  /** The same for its polish; null when it was not polished. */
  polishStopped: z.string().nullable(),
}).strict();
export type DraftMetrics = z.infer<typeof DraftMetricsSchema>;

export const RunMetricsSchema = z.object({
  version: z.literal(1),
  runId: z.string(), projectId: z.string(),
  mode: z.enum(['interactive', 'batch']),
  status: z.string(),
  format: z.enum(['single', 'carousel']),
  platform: z.string().nullable(),
  startedAt: z.string(), updatedAt: z.string(),
  /** First event to last, waits on the user included. */
  wallMs: ms,
  /** wallMs without the waits on the user. */
  activeMs: ms,
  waits: z.array(z.object({ kind: z.string(), ms }).strict()),
  timings: z.object({
    /** Offset of Continue from the run's start (active time, waits left out); null when the run never got there. */
    continueAtMs: msOrNull,
    firstConceptMs: msOrNull, allConceptsMs: msOrNull,
    firstConceptFromStartMs: msOrNull, allConceptsFromStartMs: msOrNull,
    /** Concepts shown in the first round of the picker (before the pick or "three more"). */
    conceptsShown: count,
    /** The user's time at the picker; null in batch mode or before the pick. */
    pickWaitMs: msOrNull,
    /** From the pick to the end of the run (carousel pages, saving, claim check). */
    afterPickMs: msOrNull,
    /** The polish stage after the pick (v4 P4.3); null while it does not exist. */
    polishMs: msOrNull,
  }).strict(),
  nodes: z.array(NodeTimingSchema),
  branches: z.array(BranchMetricsSchema),
  models: z.object({ ...calls, ...tokens, usd: z.number().min(0), ms, byNode: z.array(ModelNodeStatsSchema) }).strict(),
  /** Generated pictures (vb4 P3.3): made and stored, failed or refused, and what the image model cost. Zero in older files. */
  images: z.object({ made: count, failed: count, usd: z.number().min(0) }).strict().default({ made: 0, failed: 0, usd: 0 }),
  /** The run's cost as its budget counts it. */
  costUsd: z.number().min(0),
  errors: count,
  /** Two agents only. */
  team: z.object({ drafts: z.array(DraftMetricsSchema) }).strict().optional(),
}).strict();
export type RunMetrics = z.infer<typeof RunMetricsSchema>;
export type BranchMetrics = z.infer<typeof BranchMetricsSchema>;
