import { AGENT_KEEP_IMAGES, AGENT_MAX_POLISH_ROUNDS, AGENT_POLISH_STEPS, checkId, type CheckItem, type DesignFinding } from '@vb/schema';
import { touchedPages } from '../edit/draft.ts';
import { BudgetExceededError } from '../models/budget.ts';
import type { AgentMessage } from '../models/client.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { observe } from '../trace/langfuse.ts';
import { designReview, measuredText } from '../review/designReview.ts';
import { measuredProblems, problemLine } from '../review/problems.ts';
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
  ['footerClear', 'content reaches into the footer: shrink or tighten what is above so the part ends at y 1206 or higher; do not move the footer.'],
  ['groupOverlap', 'two groups cover each other: give the lower one room (reduce gaps or sizes above it) or remove the height, margin or move that pushes it over the other.'],
  ['overlap', 'two texts cover each other: make the text boxes narrower or smaller, or add a gap between them.'],
  ['lineThrough', 'a drawn line runs through words: end the line before the text, put the text beside it, or give the text a $bg background with padding.'],
  ['largestGap', 'an empty band splits the page: grow what is drawn on both sides into it (the next type step, bigger icons or images, more padding inside cards), or move the parts closer; a box stretched over the band does not count, only what it draws. Do not add content.'],
  ['fill', 'content stops early: scale what is there first (the next type step, bigger icons or images, more padding inside cards) until the last drawn part ends near y 1206; a stretched box does not count, only what it draws. Never put content in the footer.'],
  ['hollowPanel', 'a tall panel holds little: shrink the panel to its content (remove its height or flex) or enlarge its content (the next type step, a bigger icon); do not spread its parts apart.'],
  ['roleConsistency', 'texts of one role differ in size or weight: give every text of that role the same style.font-size and style.font-weight, on every page, unless the user asked for that one part only.'],
  ['contrast', 'the text is too close in colour to what is behind it: use the pair of the fill ($on-accent on $accent) or $ink on the page, not a lighter shade.'],
  ['textSize', 'text is under the minimum size: raise style.font-size to at least the label size of the style sheet and make room for it.'],
  ['bareLines', 'bars or lines stand in place of writing: write short real words there, or draw the thing without writing.'],
  ['emptyRows', 'rows of a list show a marker and no text: remove them, or write their text; never leave a row half done.'],
  ['coverItems', 'the cover lists what the other pages say: delete those texts from it and enlarge the headline and the visual.'],
  ['pageRepeat', 'two pages say the same: keep the text on one page and give the other its own message.'],
  ['restatesHeadline', 'a text says the headline or the core message again: delete it (op delete) or rewrite it to add something the headline does not say; give the space to what is left.'],
  ['repeatedLabel', 'the same label is used again and again: keep it once (or not at all) and let the items speak for themselves.'],
  ['widow', 'one word sits alone on the last line: change the text box width (style.width or style.max-width) so the break falls at a natural phrase.'],
  ['alignment', 'two edges almost line up: give them the same left edge, width or alignment so they line up exactly.'],
  ['typeScale', 'use a size of the style sheet for style.font-size.'],
];

/** One how-to line per kind of measured problem present, old or new. */
export function fixHints(checks: CheckItem[]): string[] {
  const kinds = new Set(checks.map((c) => c.check));
  return FIX_HINTS.filter(([k]) => kinds.has(k)).map(([k, hint]) => `${k}: ${hint}`);
}

/** A finding only the user can fix, as the reply shows it. */
const needsYouLine = (f: DesignFinding) => `- ${f.pageId}${f.partId ? ` ${f.partId}` : ''}: ${f.problem} ${f.fix}`;

/** An old problem on a field the user set by hand, which the agent may not change. */
const heldLine = (c: CheckItem) => `- ${c.pageId} ${c.nodeId}: ${c.message}. You set this by hand, so I left it.`;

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
  /** The last failed review's open P0/P1 findings and measured errors, one line each; empty when none failed. */
  lastOpen: string[] = [];
  /** The last review's findings only the user can fix (a missing photo), one line each, for the reply. */
  needsYou: string[] = [];
  /** Problems the request asked to fix that the last fresh check still found. */
  stillOpen: CheckItem[] = [];

  constructor(private readonly s: LoopState) {}

  get polishing(): boolean { return this.polishRounds > 0; }
  get reviewed(): boolean { return this.reviews > 0; }

  async check(): Promise<GateOutcome> {
    const { draft } = this.s;
    // A polish round that changed nothing: the agent decided to leave it; its reply stands.
    if (this.polishing && draft.ops.length === this.opsAtRoundStart) return { kind: 'done' };
    // Nothing edited (a question, or a save made by another tool): there is nothing to hold the design to.
    if (!draft.changed) return { kind: 'done' };
    const pages = [...new Set([...touchedPages(draft.base, draft.ops), ...touchedPages(draft.design, draft.ops)])];
    const moved = await draft.moved(pages);
    await this.recheckNamed();
    // A named problem that is still there is reviewed even when nothing moved (a recolour that did not fix the contrast).
    const toReview = [...new Set([...this.stillOpen.map((c) => c.pageId), ...moved])];
    if (!toReview.length) return { kind: 'done' };

    const round = ++this.reviews;
    const started = Date.now();
    this.s.sink.emit({ type: 'step_started', node: 'design_review', label: 'Reviewing the design' });
    let review: Awaited<ReturnType<typeof designReview>>;
    try {
      review = await observe('review-edit', 'evaluator', () => ({ input: { request: this.s.message, pages: toReview, round } }), async (o) => {
        const r = await designReview(this.s.rt, {
          projectId: this.s.projectId, runId: this.s.runId, base: draft.base, design: draft.design, pageIds: toReview,
          request: this.s.message, budget: this.s.budget, round, stillOpen: this.stillOpen, sheet: draft.sheet,
          context: { request: this.s.message, problemIds: (this.s.problems ?? []).map((c) => `${c.nodeId} (${c.check})`) },
        });
        o.update(() => ({ output: { passed: r.passed, scores: r.scores, findings: r.findings, summary: r.summary, errors: r.errors.map((c) => c.message) } }));
        return r;
      });
    } catch (e) {
      this.s.sink.emit({ type: 'step_done', node: 'design_review', ms: Date.now() - started });
      return { kind: 'skipped', note: e instanceof BudgetExceededError ? REVIEW_SKIPPED_COST : REVIEW_DID_NOT_RUN };
    }
    this.s.sink.emit({ type: 'step_done', node: 'design_review', ms: Date.now() - started });
    this.s.sink.emit({ type: 'design_review', round, passed: review.passed, scores: { ...review.scores }, findings: review.findings, summary: review.summary });
    this.needsYou = [...review.findings.filter((f) => f.needsUser).map(needsYouLine), ...review.held.map(heldLine)];
    const fixable = review.findings.filter((f) => !f.needsUser);
    if (review.passed) { this.lastOpen = []; return { kind: 'done' }; }

    const errorIds = new Set(review.errors.map(checkId));
    const asked = this.stillOpen.map((c) => `- ${c.pageId} ${c.message} (the problem the user asked to fix)`);
    const open = [...asked, ...fixable.filter((f) => f.priority !== 'P2').map(findingLine),
      ...review.errors.filter((c) => !this.stillOpen.some((o) => checkId(o) === checkId(c))).map((c) => `- ${c.pageId} ${c.message}`)];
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
    const named = [...new Set([...this.stillOpen.map((c) => c.nodeId), ...review.errors.map((c) => c.nodeId), ...fixable.map((f) => f.partId)].filter((id): id is string => Boolean(id)))];
    const hints = fixHints([...this.stillOpen, ...review.checks.filter((c) => c.severity === 'warning' || errorIds.has(checkId(c)))]);
    // The agent keeps only AGENT_KEEP_IMAGES images; send the first pages so the cover is never the one trimmed.
    const images = review.images.slice(0, AGENT_KEEP_IMAGES);
    const parts = named.map((id) => findNode(draft.design, id)?.node).filter((n) => n !== undefined).slice(0, MAX_PARTS_SHOWN);
    return {
      kind: 'polish',
      message: {
        role: 'user', images,
        text: [
          `Design review round ${round} did not pass. Scores (1-5): ${scores}.`,
          ...(this.stillOpen.length ? [`The problem the user asked you to fix is still there (a fresh check says so); fix it first, on that part:\n${untrusted(this.stillOpen.map(problemLine).join('\n'), 'still_open')}`] : []),
          `Summary: ${untrusted(review.summary, 'review_summary')}`,
          `Findings:\n${untrusted(fixable.map(findingLine).join('\n') || 'none', 'review')}`,
          `Measured problems:\n${untrusted(measuredText(review.checks, review.newErrors), 'measured')}`,
          ...(hints.length ? [`How to fix the measured problems:\n${hints.map((h) => `- ${h}`).join('\n')}`] : []),
          ...(parts.length ? [`Current JSON of the parts named above (edit from it; do not read them again):\n${untrusted(parts.map((n) => JSON.stringify(capped(n))).join('\n'), 'parts')}`] : []),
          `Fix the P0 and P1 findings and the measured errors, also the ones that were there before; keep the user's change and the text as it is. You have up to ${AGENT_POLISH_STEPS} more tool calls: put the fixes in one apply_edit, look once if you need to, then answer the user: what you changed and what you also adjusted. Screenshots below: ${images.map((im) => im.caption).join(', ')}.`,
        ].join('\n\n'),
      },
    };
  }

  /** A fresh check of the pages holding the problems the request named: the ones whose id is still there. */
  private async recheckNamed(): Promise<void> {
    const named = this.s.problems ?? [];
    if (!named.length) return;
    const now = await measuredProblems(this.s.rt, this.s.projectId, this.s.draft.design, [...new Set(named.map((c) => c.pageId))]);
    const want = new Set(named.map(checkId));
    this.stillOpen = now.filter((c) => want.has(checkId(c)));
  }
}
