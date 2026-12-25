import { MAX_PAGES, MIN_SLIDES, PAGE_FOOTER_NAME, type Design, type ElementNode, type Node, type Operation, type Page, type Run } from '@vb/schema';
import { apply } from './apply.ts';
import { copyPage } from './copy.ts';
import { isElement } from './tree.ts';

/**
 * Slides are added, copied, deleted and moved the same way on the canvas and in chat: the cover stays first, the closing
 * last, and the page and step numbers written on the slides follow (docs/carousel-frontend-plan.md 5.6).
 */

// ── The numbers a slide shows ────────────────────────────────────────────────────────────────────────────────────

/** Page numbers in a footer: "3/7", "3 of 7", "03". */
const PAGE_OF = /^(\s*)(0?)(\d{1,2})(\s*(?:\/|of|·|–|—|-)\s*)(0?)(\d{1,2})(\s*)$/i;
const PAGE_ALONE = /^(\s*)(0?)(\d{1,2})(\s*)$/;
/** Whether a text is this slide's own page number: such a text is no claim and needs no approval. */
export function isPageNumber(text: string, at: { index: number; total: number }): boolean {
  const m = PAGE_OF.exec(text);
  if (m) return Number(m[3]) === at.index + 1 && Number(m[6]) === at.total;
  const one = PAGE_ALONE.exec(text);
  return !!one && Number(one[3]) === at.index + 1;
}

/** The same number text for another slide: "03 / 07" stays in its form. `total`: how many slides there are now. */
export const pageNumberFor = (text: string, n: number, total?: number): string => {
  const pad = (zero: string, v: number) => (zero || /^\s*0\d/.test(text) ? String(v).padStart(2, '0') : String(v));
  const m = PAGE_OF.exec(text);
  if (m) return `${m[1]}${pad(m[2]!, n)}${m[4]}${total === undefined ? `${m[5]}${m[6]}` : pad(m[5]!, total)}${m[7]}`;
  const one = PAGE_ALONE.exec(text)!;
  return `${one[1]}${pad(one[2]!, n)}${one[4]}`;
};

export type Step = { n: number; of: number };
/** The number of a step as a slide may show it: "1", "01", "Step 1", "1/5", "Step 1 of 5". */
const STEP = /^\s*(?:step\s*)?0?(\d{1,2})(?:\s*(?:\/|of)\s*0?(\d{1,2}))?\s*[.:)]?\s*$/i;
/** Whether a text is the number of this slide's step: code counts the steps, so it needs no approval. */
export function isStepNumber(text: string, step: Step | null): boolean {
  const m = step && STEP.exec(text);
  return !!m && Number(m[1]) === step.n && (!m[2] || Number(m[2]) === step.of);
}
function stepNumberFor(text: string, to: Step): string {
  const values = [to.n, to.of];
  return text.replace(/\d+/g, (m) => { const v = values.shift(); return v === undefined ? m : m.length > 1 && m.startsWith('0') ? String(v).padStart(m.length, '0') : String(v); });
}

/** Which step a slide is, of how many; null when it is none, or the only one. */
export function stepAmong(order: string[], isStep: (id: string) => boolean, id: string): Step | null {
  const steps = order.filter(isStep);
  const n = steps.indexOf(id) + 1;
  return n && steps.length > 1 ? { n, of: steps.length } : null;
}

const wordsOf = (runs: Run[] | undefined) => (runs ?? []).map((r) => r.text).join('').replace(/\s+/g, ' ').trim();

/**
 * The page and step numbers written on the slides, put right after slides were added, moved or removed. `after` has the
 * new order. `madeFrom`: the slide of `before` a new one was made from, whose numbers it still shows; `sameJob` when it is
 * a step like that one, and not an empty slide.
 */
export function numberOps(before: Design, after: Design, isStep: (pageId: string) => boolean, madeFrom: Record<string, string> = {}, sameJob = true): Operation[] {
  const [was, now] = [before.pages.map((p) => p.id), after.pages.map((p) => p.id)];
  const stepNow = (id: string) => (madeFrom[id] ? sameJob && isStep(madeFrom[id]) : isStep(id));
  return after.pages.flatMap((p, i) => {
    const from = madeFrom[p.id] ?? p.id;
    const old = { index: was.indexOf(from), total: was.length };
    if (old.index < 0) return [];
    const [a, b] = [stepAmong(was, isStep, from), stepAmong(now, stepNow, p.id)];
    const visit = (node: Node, footer: boolean): Operation[] => {
      if (!isElement(node)) return [];
      const inFooter = footer || node.name === PAGE_FOOTER_NAME;
      const text = wordsOf(node.runs);
      const set = (to: string): Operation[] => (to === text ? [] : [{ op: 'setRuns', id: node.id, runs: [{ ...node.runs![0]!, text: to }], counted: true }]);
      if (text && isPageNumber(text, old) && (inFooter || node.brand === 'page' || /\D/.test(text))) return set(pageNumberFor(text, i + 1, now.length));
      if (text && a && !inFooter && isStepNumber(text, a)) return b ? set(stepNumberFor(text, b)) : [];
      return (node.children ?? []).flatMap((c) => visit(c, inFooter));
    };
    return visit(p.root, false);
  });
}

/** Moves that bring the pages into this order. */
export function orderOps(now: string[], want: string[]): Operation[] {
  const at = [...now];
  return want.flatMap((id, i): Operation[] => {
    if (at[i] === id) return [];
    at.splice(at.indexOf(id), 1);
    at.splice(i, 0, id);
    return [{ op: 'movePage', pageId: id, afterId: want[i - 1] ?? null }];
  });
}

// ── Changing the slides ──────────────────────────────────────────────────────────────────────────────────────────

/** `as`: the id of the new slide, made by whoever asks. */
export type SlideChange =
  | { op: 'add'; afterId: string; as: string }
  | { op: 'duplicate'; pageId: string; as: string }
  | { op: 'delete'; pageId: string }
  | { op: 'move'; pageId: string; to: number };

export type SlidePlan = { ok: true; ops: Operation[]; design: Design; open: string } | { ok: false; why: string };

const isFooter = (n: Node) => n.name === PAGE_FOOTER_NAME;

/** A slide with nothing on it but what all slides have: the background, the footer, the brand, and parts linked over all inner slides. */
function emptyPage(model: Page, as: string, inner: Page[]): Page {
  const everywhere = (n: Node) => !!n.link && inner.length > 1 && inner.every((p) => (p.root.children ?? []).some((c) => c.link === n.link));
  const { page } = copyPage({ ...model, root: { ...model.root, children: (model.root.children ?? []).filter((n) => isFooter(n) || !!n.brand || everywhere(n)) } }, as);
  const { locked: _locked, pinned: _pinned, ...root } = page.root as ElementNode;
  return { id: page.id, ...(page.role ? { role: 'content' as const } : {}), ...(page.textTone ? { textTone: page.textTone } : {}), background: page.background, ...(page.tokens ? { tokens: page.tokens } : {}), ...(page.fonts ? { fonts: page.fonts } : {}), root };
}

/** One change of the slides as operations, with the numbers put right; or why it cannot be. `open`: the slide to show then. */
export function planSlides(design: Design, change: SlideChange, isStep: (pageId: string) => boolean): SlidePlan {
  const order = design.pages.map((p) => p.id);
  const last = order.length - 1;
  const at = order.indexOf(change.op === 'add' ? change.afterId : change.pageId);
  const no = (why: string): SlidePlan => ({ ok: false, why });
  if (at < 0) return no('That slide is not there any more.');
  if ((change.op === 'add' || change.op === 'duplicate') && order.length >= MAX_PAGES) return no(`A carousel has at most ${MAX_PAGES} slides.`);
  if (change.op === 'delete' || change.op === 'move') {
    if (at === 0) return no('The cover stays first.');
    if (at === last) return no('The closing slide stays last.');
  }

  let ops: Operation[];
  let open: string;
  const madeFrom: Record<string, string> = {};
  const role = design.pages[at]!.role;
  // New slides stand before the closing.
  const before = at === last && last > 0;
  switch (change.op) {
    case 'add': {
      const inner = design.pages.slice(1, -1);
      const model = inner.find((p) => p.id === change.afterId) ?? (before ? inner.at(-1) : inner[0]) ?? design.pages[at]!;
      ops = [{ op: 'addPage', afterId: before ? order[at - 1]! : change.afterId, page: emptyPage(model, change.as, inner) }];
      madeFrom[change.as] = model.id;
      open = change.as;
      break;
    }
    case 'duplicate':
      ops = [
        { op: 'duplicatePage', pageId: change.pageId, as: change.as },
        ...(before ? [{ op: 'movePage' as const, pageId: change.as, afterId: order[at - 1]! }] : []),
        ...(role && role !== 'content' ? [{ op: 'setPage' as const, pageId: change.as, role: 'content' as const }] : []),
      ];
      madeFrom[change.as] = change.pageId;
      open = change.as;
      break;
    case 'delete':
      if (order.length <= MIN_SLIDES) return no(`A carousel has at least ${MIN_SLIDES} slides.`);
      ops = [{ op: 'deletePage', pageId: change.pageId }];
      open = order[at + 1]!;
      break;
    case 'move': {
      const to = Math.min(Math.max(change.to, 1), last - 1);
      const want = order.filter((id) => id !== change.pageId);
      want.splice(to, 0, change.pageId);
      ops = to === at ? [] : [{ op: 'movePage', pageId: change.pageId, afterId: want[to - 1]! }];
      open = change.pageId;
    }
  }
  const moved = apply(design, ops, { author: 'user' });
  if (moved.skipped.length) return no(moved.skipped[0]!.message);
  const numbers = numberOps(design, moved.design, isStep, madeFrom, change.op === 'duplicate');
  const done = apply(moved.design, numbers, { author: 'user' });
  return { ok: true, ops: [...ops, ...numbers], design: done.design, open };
}
