import { AGENT_KEEP_IMAGES, AGENT_MAX_POLISH_ROUNDS, AGENT_POLISH_STEPS, type CheckItem, type DesignFinding } from '@vb/schema';
import { touchedPages } from '../edit/draft.ts';
import { BudgetExceededError } from '../models/budget.ts';
import type { AgentMessage } from '../models/client.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { designReview, measuredText } from '../review/designReview.ts';
import { findNode } from '@vb/ops';
import { capped } from '../tools/readPart.ts';
import type { LoopState } from '../tools/types.ts';

/** What the loop does after the agent stops calling tools. */
export type GateOutcome =
  | { kind: 'done' }
  | { kind: 'skipped'; note: string }
  | { kind: 'polish'; message: AgentMessage }
  | { kind: 'final'; message: AgentMessage };

export const REVIEW_SKIPPED_COST = 'The design review was skipped: cost cap reached.';
export const REVIEW_DID_NOT_RUN = 'The design review did not run.';

/** Parts the review names, most important first, at most this many in the polish message. */
const MAX_PARTS_SHOWN = 6;

/** How to fix each kind of measured problem with the edit ops, for the cheap agent model. Order is the order shown. */
const FIX_HINTS: [CheckItem['check'], string][] = [
  ['squashed', 'a full flex container is squeezing the part: set its style.flex-shrink to "0", then make room by reducing gaps, margins or nearby sizes.'],
  ['overflow', 'text or a part is past the page edge or cut off: make the text box wider (style.width), step the size down the scale, or reduce gaps above it.'],
  ['margin', 'a part is inside the page margin: shift it with move.x / move.y or reduce what pushes it (gaps, sizes) so it sits inside the margin.'],
  ['widow', 'one word sits alone on the last line: change the text box width (style.width or style.max-width) so the break falls at a natural phrase.'],
  ['alignment', 'two edges almost line up: give them the same left edge, width or alignment so they line up exactly.'],
  ['typeScale', 'use a size from the type scale for style.font-size.'],
];

const checkKey = (c: CheckItem) => `${c.check}|${c.pageId}|${c.nodeId ?? ''}`;

/** One how-to line per measured problem kind present among the warnings and the new errors (old errors get none). */
export function fixHints(checks: CheckItem[], newErrors: CheckItem[]): string[] {
  const fresh = new Set(newErrors.map(checkKey));
  const kinds = new Set(checks.filter((c) => c.severity === 'warning' || fresh.has(checkKey(c))).map((c) => c.check));
  return FIX_HINTS.filter(([k]) => kinds.has(k)).map(([k, hint]) => `${k}: ${hint}`);
}

/** A finding only the user can fix, as the reply shows it. */
const needsYouLine = (f: DesignFinding) => `- ${f.pageId}${f.partId ? ` ${f.partId}` : ''}: ${f.problem} ${f.fix}`;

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
  /** The last failed review's open P0/P1 findings and new measured errors, one line each; empty when none failed. */
  lastOpen: string[] = [];
  /** The last review's findings only the user can fix (a missing photo), one line each, for the reply. */
  needsYou: string[] = [];

  constructor(private readonly s: LoopState) {}

  get polishing(): boolean { return this.polishRounds > 0; }
  get reviewed(): boolean { return this.reviews > 0; }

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
    this.needsYou = review.findings.filter((f) => f.needsUser).map(needsYouLine);
    const fixable = review.findings.filter((f) => !f.needsUser);
    if (review.passed) { this.lastOpen = []; return { kind: 'done' }; }

    const open = [...fixable.filter((f) => f.priority !== 'P2').map(findingLine), ...review.newErrors.map((c: CheckItem) => `- ${c.pageId} ${c.message}`)];
    this.lastOpen = open;
    // Nothing the agent can fix: no polish round; what only the user can fix is listed in the reply.
    if (!open.length && this.needsYou.length) return { kind: 'done' };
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
    const named = [...new Set([...review.newErrors.map((c) => c.nodeId), ...fixable.map((f) => f.partId)].filter((id): id is string => Boolean(id)))];
    const hints = fixHints(review.checks, review.newErrors);
    // The agent keeps only AGENT_KEEP_IMAGES images; send the first pages so the cover is never the one trimmed.
    const images = review.images.slice(0, AGENT_KEEP_IMAGES);
    const parts = named.map((id) => findNode(draft.design, id)?.node).filter((n) => n !== undefined).slice(0, MAX_PARTS_SHOWN);
    return {
      kind: 'polish',
      message: {
        role: 'user', images,
        text: [
          `Design review round ${round} did not pass. Scores (1-5): ${scores}.`,
          `Summary: ${untrusted(review.summary, 'review_summary')}`,
          `Findings:\n${untrusted(fixable.map(findingLine).join('\n') || 'none', 'review')}`,
          `Measured problems:\n${untrusted(measuredText(review.checks, review.newErrors), 'measured')}`,
          ...(hints.length ? [`How to fix the measured problems:\n${hints.map((h) => `- ${h}`).join('\n')}`] : []),
          ...(parts.length ? [`Current JSON of the parts named above (edit from it; do not read them again):\n${untrusted(parts.map((n) => JSON.stringify(capped(n))).join('\n'), 'parts')}`] : []),
          `Fix the P0 and P1 findings and the new measured errors; keep the user's change and the text as it is. You have up to ${AGENT_POLISH_STEPS} more tool calls: put the fixes in one apply_edit, look once if you need to, then answer the user: what you changed and what you also adjusted. Screenshots below: ${images.map((im) => im.caption).join(', ')}.`,
        ].join('\n\n'),
      },
    };
  }
}
