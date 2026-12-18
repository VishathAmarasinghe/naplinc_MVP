import { AGENT_MAX_POLISH_ROUNDS, AGENT_POLISH_STEPS, type CheckItem, type DesignFinding } from '@vb/schema';
import { touchedPages } from '../edit/draft.ts';
import { BudgetExceededError } from '../models/budget.ts';
import type { AgentMessage } from '../models/client.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { designReview, measuredText } from '../review/designReview.ts';
import type { LoopState } from '../tools/types.ts';

/** What the loop does after the agent stops calling tools. */
export type GateOutcome =
  | { kind: 'done' }
  | { kind: 'skipped'; note: string }
  | { kind: 'polish'; message: AgentMessage }
  | { kind: 'final'; message: AgentMessage };

export const REVIEW_SKIPPED_COST = 'The design review was skipped: cost cap reached.';
export const REVIEW_DID_NOT_RUN = 'The design review did not run.';

const findingLine = (f: DesignFinding) => `- ${f.priority} ${f.pageId}${f.partId ? ` ${f.partId}` : ''}: ${f.problem} Fix: ${f.fix}`;

/**
 * The design review the model cannot skip (spec 04b): after a change that moved or resized something, review the
 * moved pages; on a fail, hand the findings back for up to AGENT_MAX_POLISH_ROUNDS rounds of polish.
 */
export class ReviewGate {
  private reviews = 0;
  private polishRounds = 0;
  private opsAtRoundStart = 0;
  /** Index in the draft's ops where polish began; null when there was no polish. */
  polishStart: number | null = null;

  constructor(private readonly s: LoopState) {}

  get polishing(): boolean { return this.polishRounds > 0; }

  async check(): Promise<GateOutcome> {
    const { draft } = this.s;
    // A polish round that changed nothing: the agent decided to leave it; its reply stands.
    if (this.polishing && draft.ops.length === this.opsAtRoundStart) return { kind: 'done' };
    const pages = [...new Set([...touchedPages(draft.base, draft.ops), ...touchedPages(draft.design, draft.ops)])];
    const moved = await draft.moved(pages);
    if (!moved.length) return { kind: 'done' };

    const round = ++this.reviews;
    const started = Date.now();
    this.s.sink.emit({ type: 'step_started', node: 'design_review', label: 'Reviewing the design' });
    let review: Awaited<ReturnType<typeof designReview>>;
    try {
      review = await designReview(this.s.rt, {
        projectId: this.s.projectId, runId: this.s.runId, base: draft.base, design: draft.design, pageIds: moved,
        request: this.s.message, budget: this.s.budget, round,
      });
    } catch (e) {
      this.s.sink.emit({ type: 'step_done', node: 'design_review', ms: Date.now() - started });
      return { kind: 'skipped', note: e instanceof BudgetExceededError ? REVIEW_SKIPPED_COST : REVIEW_DID_NOT_RUN };
    }
    this.s.sink.emit({ type: 'step_done', node: 'design_review', ms: Date.now() - started });
    this.s.sink.emit({ type: 'design_review', round, passed: review.passed, scores: { ...review.scores }, findings: review.findings, summary: review.summary });
    if (review.passed) return { kind: 'done' };

    const open = [...review.findings.filter((f) => f.priority !== 'P2').map(findingLine), ...review.newErrors.map((c: CheckItem) => `- ${c.pageId} ${c.message}`)];
    if (this.polishRounds >= AGENT_MAX_POLISH_ROUNDS) {
      return {
        kind: 'final',
        message: {
          role: 'user', images: [],
          text: `Design review still open:\n${untrusted(open.join('\n') || review.summary, 'review')}\n\nReply to the user now: what you changed, what you also adjusted, and what is still open.`,
        },
      };
    }
    this.polishRounds += 1;
    this.polishStart ??= draft.ops.length;
    this.opsAtRoundStart = draft.ops.length;
    this.s.polishing = true;
    const scores = Object.entries(review.scores).map(([k, v]) => `${k} ${v}`).join(', ');
    return {
      kind: 'polish',
      message: {
        role: 'user', images: review.images,
        text: [
          `Design review round ${round} did not pass. Scores (1-5): ${scores}.`,
          `Summary: ${untrusted(review.summary, 'review_summary')}`,
          `Findings:\n${untrusted(review.findings.map(findingLine).join('\n') || 'none', 'review')}`,
          `Measured problems:\n${untrusted(measuredText(review.checks, review.newErrors), 'measured')}`,
          `Fix the P0 and P1 findings and the new measured errors; keep the user's change and the text as it is. You have up to ${AGENT_POLISH_STEPS} more tool calls; then answer the user: what you changed and what you also adjusted. The screenshots the reviewer saw are below.`,
        ].join('\n\n'),
      },
    };
  }
}
