import { z } from 'zod';
import { CheckReportSchema } from './agent.ts';
import { TeamMessageSchema } from './team.ts';

/** `stopped`: a two-agent run that a server stop broke off between two saved steps; it can continue from there. */
export const RUN_STATUSES = ['running', 'interrupted', 'done', 'failed', 'needs_text', 'cancelled', 'stopped'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const CostEntrySchema = z.object({
  node: z.string(), branch: z.string().optional(), model: z.string(),
  inputTokens: z.number().int().min(0), outputTokens: z.number().int().min(0), usd: z.number().min(0), ms: z.number().min(0),
}).strict();
export type CostEntry = z.infer<typeof CostEntrySchema>;

export const RunErrorSchema = z.object({ node: z.string(), branch: z.string().optional(), message: z.string(), retryable: z.boolean() }).strict();
export type RunError = z.infer<typeof RunErrorSchema>;

// `ops_applied.result` is an OpResult; it is checked loosely here because operations are validated by @vb/ops.
const OpResultLoose = z.object({
  version: z.number().int(), applied: z.array(z.unknown()), skipped: z.array(z.unknown()), entryId: z.string().nullable(),
}).passthrough();

export const RunEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('step_started'), node: z.string(), branch: z.string().optional(), slideId: z.string().optional(), label: z.string().optional(), ms: z.number().optional(), usd: z.number().optional() }).strict(),
  z.object({ type: z.literal('step_done'), node: z.string(), branch: z.string().optional(), slideId: z.string().optional(), label: z.string().optional(), ms: z.number().optional(), usd: z.number().optional() }).strict(),
  z.object({ type: z.literal('agent_note'), text: z.string() }).strict(),
  /** The chat worked out a template on the user's slides: the before and after view opens, where they decide. */
  z.object({ type: z.literal('template_view'), slug: z.string(), name: z.string() }).strict(),
  /** The user asked for a carousel about something else: the app offers to make it as a new one, from these words. */
  z.object({ type: z.literal('new_carousel'), text: z.string() }).strict(),
  z.object({ type: z.literal('message_delta'), text: z.string() }).strict(),
  z.object({ type: z.literal('interrupt'), kind: z.enum(['question', 'approve_copy', 'pick_concept']), data: z.unknown() }).strict(),
  /** Two agents: the words are ready or changed, and who wrote what to whom. */
  z.object({ type: z.literal('copy_saved'), version: z.number().int().min(1), headline: z.string(), texts: z.number().int().min(0), branch: z.string().optional(), slideId: z.string().optional() }).strict(),
  z.object({ type: z.literal('agent_message'), message: TeamMessageSchema, branch: z.string().optional(), slideId: z.string().optional() }).strict(),
  z.object({ type: z.literal('concept_ready'), conceptId: z.string(), idea: z.string(), thumbnail: z.string(), /** family · theme · bold move (vb4 P2.1). */ direction: z.string().optional() }).strict(),
  /** Two agents: a draft has a new version, with its picture and how many problems still block it. */
  z.object({ type: z.literal('draft_updated'), branch: z.string(), slideId: z.string().optional(), version: z.number().int().min(1), thumbnail: z.string(), blocked: z.number().int().min(0) }).strict(),
  /** Two agents: the designer polishes a picked draft, and is finished with it. */
  z.object({ type: z.literal('polish_started'), branch: z.string() }).strict(),
  z.object({ type: z.literal('polish_done'), branch: z.string(), version: z.number().int().min(1).nullable(), thumbnail: z.string(), status: z.string() }).strict(),
  /**
   * One step of an agent, for people to follow (phase 5). `slideId`: the slide it draws, as several are drawn at once. `thinking`: the model's readable summary of what it
   * thought ("" when it gave none); `tool`: the tool it chose, null when it answered without one; `args`: the tool's
   * arguments, shortened (a page's HTML is only counted); `text`: what it wrote besides the tool call.
   */
  z.object({
    type: z.literal('agent_step'), agent: z.enum(['content', 'design', 'chat']), branch: z.string().optional(), slideId: z.string().optional(), callId: z.string(),
    thinking: z.string(), tool: z.string().nullable(), args: z.record(z.string()).optional(), text: z.string().optional(),
  }).strict(),
  /** Two agents: what a tool gave back to the agent, shortened; `ok` false when it was refused or failed. */
  z.object({ type: z.literal('agent_tool_result'), agent: z.enum(['content', 'design', 'chat']), branch: z.string().optional(), slideId: z.string().optional(), callId: z.string(), tool: z.string(), text: z.string(), ok: z.boolean() }).strict(),
  /** Two agents, at the save: the words that changed during design, the facts added, and the labels the designer added. */
  z.object({
    type: z.literal('copy_changes'), branch: z.string(),
    changes: z.array(z.object({ id: z.string(), before: z.string().nullable(), after: z.string().nullable(), byUser: z.literal(true).optional() }).strict()),
    newFacts: z.array(z.string()), labels: z.array(z.string()),
  }).strict(),
  z.object({ type: z.literal('ops_applied'), result: OpResultLoose, author: z.enum(['user', 'agent']), polishFrom: z.number().int().min(0).optional(),
    /** What the change is called, and what it did in words: an old conversation reads the same when the parts are gone. */
    label: z.string().optional(), said: z.object({ applied: z.array(z.string()), skipped: z.array(z.string()) }).strict().optional() }).strict(),
  z.object({ type: z.literal('check_report'), report: CheckReportSchema }).strict(),
  z.object({ type: z.literal('cost_update'), totalUsd: z.number().min(0) }).strict(),
  z.object({ type: z.literal('error'), error: RunErrorSchema }).strict(),
  z.object({ type: z.literal('done') }).strict(),
  z.object({ type: z.literal('run_status'), runId: z.string(), status: z.enum(RUN_STATUSES) }).strict(),
  z.object({
    type: z.literal('design_review'), round: z.number().int().min(1), passed: z.boolean(), scores: z.record(z.number()),
    findings: z.array(z.object({ priority: z.enum(['P0', 'P1', 'P2']), pageId: z.string(), partId: z.string().nullable(), problem: z.string(), fix: z.string(), needsUser: z.boolean().optional() }).strict()),
    summary: z.string(),
  }).strict(),
]);
export type RunEvent = z.infer<typeof RunEventSchema>;

export const AssetSchema = z.object({
  id: z.string().min(1), file: z.string().min(1), preview: z.string().min(1), mime: z.string().min(1),
  width: z.number().int().positive(), height: z.number().int().positive(), brightness: z.number().min(0).max(1), createdAt: z.string(),
  /** Where the picture comes from; absent on uploads (the user confirmed their rights at upload). */
  rights: z.literal('generated').optional(),
  /** A generated picture: the prompt it was made from, and what it shows. */
  prompt: z.string().optional(),
  alt: z.string().optional(),
  /** The picture of the user's brand this is a copy of: it is copied only once. */
  from: z.string().optional(),
}).strict();
export type Asset = z.infer<typeof AssetSchema>;

export const BIN_DAYS = 30;
export const ProjectMetaSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  name: z.string().min(1),
  createdAt: z.string(),
  head: z.number().int().min(1),
  latest: z.number().int().min(1),
  undo: z.array(z.number().int().min(1)),
  redo: z.array(z.number().int().min(1)),
  /** The last change to the slides or the name; missing in projects made before it was kept. */
  updatedAt: z.string().optional(),
  /** In the bin since then. It is removed for good after BIN_DAYS. */
  deletedAt: z.string().optional(),
}).strict();
export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;
