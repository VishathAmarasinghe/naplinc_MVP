import { isFilledPage, LARGEST_GAP_ERROR_PX, walkNodes, type CheckItem, type CheckReport, type CopySheet, type Design, type Node } from '@vb/schema';
import { isPageNumber, isStepNumber } from '@vb/ops';
import { withoutListNumbers } from '../../nodes/claimCheck.ts';
import { claimTexts, type ClaimText } from '../../nodes/claimTexts.ts';
import { measuredValue } from '../../review/problems.ts';
import { AGENT_FOOTER_NAME } from './footer.ts';
import type { SlideAt } from './state.ts';
import { approvedTextOf, compareWithPage, shownInFull, textsContaining } from '../copy.ts';

/**
 * What keeps a page from being submitted, and what the designer is only told (visual-builder/docs/two-agent-plan.md A7). Code blocks
 * what is broken or untrue; how good the page looks is the designer's own judgement.
 */
const BLOCKING = new Set<CheckItem['check']>([
  'overflow', 'overlap', 'groupOverlap', 'lineThrough', 'margin', 'squashed', 'textSize', 'contrast', 'schema', 'emptyRows',
  // Against the style sheet of the carousel.
  'consistency',
  // Grey bars in place of writing (docs/carousel-plan.md phase 3): on five of seven slides in the paid run of 2026-12-24.
  'bareLines',
  // The lower part of the page left empty (owner, 2026-12-22: it was on most pages while it was only asked about).
  'fill',
]);
const FILL_HOW = ' Use the height: make the main visual or the words larger, spread the parts over the page, or, when a box holds the last text, make the box longer and its content larger, with 40px free inside below it. Never push a text onto the edge of its box, and never add words or decoration only to fill it.';
const BARE_HOW = ' Write there: approved texts of the kind "example" are made for it, under a small label "Example". Without such words, ask the content agent for them, or draw the thing so that it needs no writing: larger, closer, or by its parts, each with its name.';
/**
 * Not said: the approved words cover the first two, and the converter's list the third. The footer zone is kept free for
 * a footer code draws; the design agent draws its own (footer.ts). The sizes come from the style sheet.
 */
const SAID_ELSEWHERE = new Set<CheckItem['check']>(['mustInclude', 'coverItems', 'sanitise', 'footerClear', 'typeRatio', 'typeScale']);

export type Judgement = { blocked: string[]; info: string[]; gap: string | null; added: string[] };

/** Measurements about space, for a colleague who cannot see the page measured. */
const SPACE = new Set<CheckItem['check']>(['largestGap', 'fill', 'hollowPanel']);

const line = (i: CheckItem) => {
  const value = measuredValue(i);
  return `${i.nodeId ? `${i.nodeId} ` : ''}${i.message}${value && !i.message.includes(value) ? ` (${value})` : ''}`.replace(/\s+/g, ' ');
};

/** Ids of everything inside a part with the role decoration. */
function decorationIds(design: Design): Set<string> {
  const out = new Set<string>();
  for (const p of design.pages) for (const n of walkNodes(p.root)) if (n.role === 'decoration') for (const x of walkNodes(n)) out.add(x.id);
  return out;
}

/** A block's data is one text for the claim check; here every field of it is a text of its own. */
const pieces = (t: ClaimText) => (t.block ? t.text.split(' · ') : [t.text]);

/** The texts a reader can see: not those inside a decoration, where nothing is checked. */
function readableTexts(design: Design): string[] {
  const decoration = decorationIds(design);
  return withoutListNumbers(claimTexts(design)).filter((t) => !decoration.has(t.partId)).flatMap(pieces);
}

/** The approved texts the page does not show (yet): required ones not in full, and optional ones left out. */
export function notOnPage(design: Design, copy: CopySheet): string[] {
  const readable = readableTexts(design);
  const { missing } = compareWithPage(copy, readable);
  const seen = new Set(readable.map((t) => approvedTextOf(copy, t)?.id));
  const short = new Set(missing.map((t) => t.id));
  return [
    ...missing.map((t) => `[${t.id}] "${t.text}" (required, not on the page in full)`),
    ...copy.texts.filter((t) => !t.required && !seen.has(t.id) && !short.has(t.id)).map((t) => `[${t.id}] "${t.text}" (optional, left out)`),
  ];
}

/** The measured empty areas of a page. */
export const spaceLines = (report: CheckReport): string[] => report.items.filter((i) => SPACE.has(i.check)).map(line);

/** The words of the page against the approved ones, as lines that say what to do. */
const NOT_APPROVED = 'is not in the approved words';
const NOT_IN_FULL = 'must be on the page in full';
/** Whether a blocked line is about the words (a text not approved, or an approved one missing). */
export const isWordLine = (l: string): boolean => l.includes(NOT_APPROVED) || l.includes(NOT_IN_FULL);

/** Whether a step slide shows which step it is: read as text, outside the footer, whose page number is another count. */
function showsStep(design: Design, step: { n: number; of: number }): boolean {
  const elsewhere = decorationIds(design);
  for (const p of design.pages) for (const n of walkNodes(p.root)) if (n.name === AGENT_FOOTER_NAME) for (const x of walkNodes(n)) elsewhere.add(x.id);
  return claimTexts(design).some((t) => !elsewhere.has(t.partId) && isStepNumber(t.text, step));
}

export function wordProblems(design: Design, copy: CopySheet, at?: SlideAt): { blocked: string[]; added: string[] } {
  const all = withoutListNumbers(claimTexts(design)).flatMap(pieces).filter((t) => !at || !(isPageNumber(t, at) || isStepNumber(t, at.step)));
  // Words in a background drawing are not checked for size and contrast, so the reader cannot be expected to read them there.
  const readable = readableTexts(design);
  const { foreign, added } = compareWithPage(copy, all);
  const { missing } = compareWithPage(copy, readable);
  const examples = readable.filter((t) => approvedTextOf(copy, t)?.kind === 'example');
  const labelled = readable.some((t) => /\b(example|sample)\b/i.test(t) && !examples.includes(t));
  return {
    added,
    blocked: [
      ...(at?.step && !showsStep(design, at.step) ? [`The slide does not show that it is step ${at.step.n} of ${at.step.of}: put "${at.step.n}" or "Step ${at.step.n}" on it as a text of its own, in the same place on every step slide.`] : []),
      ...foreign.map((t) => `"${t}" ${NOT_APPROVED}. Use an approved text exactly, or remove it. Your own labels may have up to 3 words and no numbers.`),
      ...missing.map((t) => `[${t.id}] "${t.text}" ${NOT_IN_FULL}, in these words${all.some((x) => approvedTextOf(copy, x)?.id === t.id) ? ' (part of it is missing or changed, or stands inside a decoration)' : ''}.`),
      ...(examples.length && !labelled ? [`"${examples[0]}" is made-up sample content: put a small visible label "Example" on its panel.`] : []),
    ],
  };
}

export function judgePage(design: Design, report: CheckReport, copy: CopySheet, at?: SlideAt): Judgement {
  const words = wordProblems(design, copy, at);
  // The space of a filled slide is its template's composition, checked when the template was made: said, not blocked.
  const composed = design.pages.every(isFilledPage);
  const blocks = (i: CheckItem) => i.severity === 'error' && (BLOCKING.has(i.check) || i.check === 'sanitise') && !(composed && i.check === 'fill');
  // Asked about once on submit: a hole between parts. The lower part of the page left unused blocks (BLOCKING).
  const gap = report.items.find((i) => i.check === 'largestGap' && (i.measured?.px ?? 0) > LARGEST_GAP_ERROR_PX);
  return {
    blocked: [...report.items.filter(blocks).map((i) => line(i) + (i.check === 'fill' ? FILL_HOW : i.check === 'bareLines' ? BARE_HOW : '')), ...words.blocked],
    info: report.items.filter((i) => !blocks(i) && !SAID_ELSEWHERE.has(i.check)).map(line),
    gap: gap ? line(gap) : null,
    added: words.added,
  };
}

/**
 * Every text node with the approved text it comes from: which facts stand behind the page's words, for the source line
 * and the claim check. A part that is only a piece of an approved text ("61%" above the rest of the headline) carries the
 * facts of that text when the page shows it in full, so the claim check does not read the piece as a claim of its own.
 */
export function claimsOf(design: Design, copy: CopySheet): { claims: Design['claims']; showsSource: boolean } {
  const claims: Design['claims'] = [];
  const full = shownInFull(copy, readableTexts(design));
  let showsSource = false;
  for (const page of design.pages) {
    for (const n of walkNodes(page.root) as Generator<Node & { runs?: { text: string }[] }>) {
      if (!Array.isArray(n.runs)) continue;
      const sentence = n.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      const from = approvedTextOf(copy, sentence);
      if (from?.kind === 'source') showsSource = true;
      const factIds = from ? from.factIds : [...new Set(textsContaining(copy, sentence).filter((t) => full.has(t.id)).flatMap((t) => t.factIds))];
      if (factIds.length) claims.push({ nodeId: n.id, factIds, sentence, kind: 'factual', status: 'supported' });
    }
  }
  return { claims, showsSource };
}

/** The approved source lines on the page get the role `source`, whatever role the designer gave them: code knows what they are. */
export function markSources(design: Design, copy: CopySheet): Design {
  const mark = (n: Node): Node => {
    const t = n as Node & { runs?: { text: string }[]; children?: Node[] };
    const own = Array.isArray(t.runs) && n.role !== 'source' && approvedTextOf(copy, t.runs.map((r) => r.text).join(''))?.kind === 'source';
    const children = Array.isArray(t.children) ? t.children.map(mark) : undefined;
    return own || (children && children.some((c, i) => c !== t.children![i])) ? ({ ...n, ...(own ? { role: 'source' } : {}), ...(children ? { children } : {}) } as Node) : n;
  };
  return { ...design, pages: design.pages.map((p) => ({ ...p, root: mark(p.root) as typeof p.root })) };
}
