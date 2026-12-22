import { footerIds, LARGEST_GAP_ERROR_PX, USABLE_AREA, walkNodes, type CheckItem, type CheckReport, type CopySheet, type Design, type Node } from '@vb/schema';
import { withoutListNumbers } from '../../nodes/claimCheck.ts';
import { claimTexts, type ClaimText } from '../../nodes/claimTexts.ts';
import { measuredValue } from '../../review/problems.ts';
import { approvedTextOf, compareWithPage } from '../copy.ts';

/**
 * What keeps a page from being submitted, and what the designer is only told (docs/two-agent-plan.md A7). Code blocks
 * what is broken or untrue; how good the page looks is the designer's own judgement.
 */
const BLOCKING = new Set<CheckItem['check']>([
  'overflow', 'overlap', 'groupOverlap', 'lineThrough', 'footerClear', 'margin', 'squashed', 'textSize', 'contrast', 'schema', 'emptyRows',
]);
/** Reported in other words: the approved words cover the first two, and the converter's list the third. */
const SAID_ELSEWHERE = new Set<CheckItem['check']>(['mustInclude', 'coverItems', 'sanitise']);

/** An unused lower part of the page this tall is asked about: a fifth of the usable height. */
const FILL_ASK_PX = Math.round(0.2 * (USABLE_AREA.bottom - USABLE_AREA.top));

export type Judgement = { blocked: string[]; info: string[]; gap: string | null; added: string[] };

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

/** The words of the page against the approved ones, as lines that say what to do. */
export function wordProblems(design: Design, copy: CopySheet): { blocked: string[]; added: string[] } {
  const decoration = decorationIds(design);
  const texts = withoutListNumbers(claimTexts(design));
  const all = texts.flatMap(pieces);
  // Words in a background drawing are not checked for size and contrast, so the reader cannot be expected to read them there.
  const readable = texts.filter((t) => !decoration.has(t.partId)).flatMap(pieces);
  const { foreign, added } = compareWithPage(copy, all);
  const { missing } = compareWithPage(copy, readable);
  const examples = readable.filter((t) => approvedTextOf(copy, t)?.kind === 'example');
  const labelled = readable.some((t) => /\b(example|sample)\b/i.test(t) && !examples.includes(t));
  return {
    added,
    blocked: [
      ...foreign.map((t) => `"${t}" is not in the approved words. Use an approved text exactly, or remove it. Your own labels may have up to 3 words and no numbers.`),
      ...missing.map((t) => `[${t.id}] "${t.text}" must be on the page in full, in these words${all.some((x) => approvedTextOf(copy, x)?.id === t.id) ? ' (part of it is missing or changed, or stands inside a decoration)' : ''}.`),
      ...(examples.length && !labelled ? [`"${examples[0]}" is made-up sample content: put a small visible label "Example" on its panel.`] : []),
    ],
  };
}

export function judgePage(design: Design, report: CheckReport, copy: CopySheet): Judgement {
  const words = wordProblems(design, copy);
  const blocks = (i: CheckItem) => i.severity === 'error' && (BLOCKING.has(i.check) || i.check === 'sanitise');
  // Asked about once on submit: a hole between parts, or the lower part of the page left unused.
  const gap = report.items.find((i) => i.check === 'largestGap' && (i.measured?.px ?? 0) > LARGEST_GAP_ERROR_PX)
    ?? report.items.find((i) => i.check === 'fill' && (i.measured?.px ?? 0) > FILL_ASK_PX);
  return {
    blocked: [...report.items.filter(blocks).map(line), ...words.blocked],
    info: report.items.filter((i) => !blocks(i) && !SAID_ELSEWHERE.has(i.check)).map(line),
    gap: gap ? line(gap) : null,
    added: words.added,
  };
}

/** Every text node with the approved text it comes from: which facts stand behind the page's words, for the source line and the claim check. */
export function claimsOf(design: Design, copy: CopySheet): { claims: Design['claims']; showsSource: boolean } {
  const claims: Design['claims'] = [];
  let showsSource = false;
  for (const page of design.pages) {
    const footer = footerIds(page); // drawn by code, from these claims
    for (const n of walkNodes(page.root) as Generator<Node & { runs?: { text: string }[] }>) {
      if (!Array.isArray(n.runs) || footer.has(n.id)) continue;
      const sentence = n.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      const from = approvedTextOf(copy, sentence);
      if (from?.kind === 'source') showsSource = true;
      if (from?.factIds.length) claims.push({ nodeId: n.id, factIds: from.factIds, sentence, kind: 'factual', status: 'supported' });
    }
  }
  return { claims, showsSource };
}
