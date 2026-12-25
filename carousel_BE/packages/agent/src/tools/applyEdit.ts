import { iconCandidates } from '@vb/assets';
import { copiesOf, describeOp, describeSkipped, findNode, linkedAround, spread } from '@vb/ops';
import { ApplyEditArgsSchema, FOOTER_MANAGED, FOOTER_ZONE, ICON_CANDIDATES, type ApplyEditArgs, type Design, type LlmOp } from '@vb/schema';
import { footerOps } from '../edit/carousel.ts';
import { touchedPages } from '../edit/draft.ts';
import { toOperations } from '../edit/toOperations.ts';
import { untrusted } from '../prompts/untrusted.ts';
import type { HardToRead } from '../review/reading.ts';
import { problemLine, styleSheetOf } from '../review/problems.ts';
import { askedFor, openedLine } from './asked.ts';
import { textOutput, type AgentTool } from './types.ts';

export const POLISH_KEEPS_TEXT = 'Polish keeps the text as it is';

/** Whether a part holds copy: text runs or block data, in it or below it. */
function holdsText(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const n = node as { runs?: unknown[]; data?: unknown; children?: unknown[] };
  if ((Array.isArray(n.runs) && n.runs.length > 0) || n.data !== undefined) return true;
  return Array.isArray(n.children) && n.children.some(holdsText);
}

/**
 * A change to the copy: setRuns; a set on block data that writes a string or removes or replaces data (null, a list or
 * an object); adding or removing a block item; deleting a part that holds text.
 */
function isTextEdit(op: LlmOp, design: Design): boolean {
  switch (op.op) {
    case 'setRuns': return true;
    case 'blockItem': return op.action !== 'move';
    case 'delete': return holdsText(findNode(design, op.id)?.node);
    case 'set': {
      if (op.path !== 'data' && !op.path.startsWith('data.')) return false;
      try {
        const v: unknown = JSON.parse(op.valueJson);
        return typeof v !== 'number' && typeof v !== 'boolean';
      } catch { return false; }
    }
    default: return false;
  }
}

/** The user's message talks about highlighting or colour, so the agent may remove a highlight. */
const ASKS_ABOUT_HIGHLIGHT = /\b(highlight\w*|accent\w*|colou?r\w*|mark\w*|emphas\w*|plain|yellow)\b/i;

/**
 * Keeping a text's words but dropping every highlight (mark) loses the design's emphasis: refused unless the user asked
 * about highlighting. New words are a rewrite and may drop it. The reason names the words so the agent can mark them.
 */
function dropsHighlight(op: LlmOp, design: Design, message: string): string | null {
  if (op.op !== 'setRuns' || ASKS_ABOUT_HIGHLIGHT.test(message)) return null;
  const node = findNode(design, op.id)?.node as { runs?: { text: string; mark?: string }[] } | undefined;
  const marked = (node?.runs ?? []).filter((r) => r.mark).map((r) => r.text.trim());
  if (!marked.length || op.runs.some((r) => r.mark)) return null;
  const words = (runs: { text: string }[]) => runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
  if (words(op.runs) !== words(node!.runs!)) return null;
  return `keeps the highlight on "${marked.join('", "')}": give the highlighted words their mark again (mark "accent" or "primary"); only the user can ask to remove a highlight`;
}

/** "Only on slide 4": then the footer of the other slides stays as it is. */
const ONE_SLIDE_ONLY = /\b(only|just)\b[^.?!]*\b(slide|page|this|here)\b|\b(slide|page) \d+ only\b/i;

/** Slides on which a part that is the same on several was changed along. */
const alongOn = (before: Design, ops: { id?: string }[]): string[] => {
  const links = new Set(ops.flatMap((op) => { const link = op.id && linkedAround(before, op.id)?.root.link; return link ? [link] : []; }));
  return [...new Set([...links].flatMap((l) => copiesOf(before, l).map((c) => c.pageId)))];
};
/** The words nobody can read now, each once. */
export const faintLines = (texts: HardToRead[]): string[] => texts.map((t) => untrusted(`${t.pageId} ${t.nodeId} "${t.name}": ${t.message}${t.words ? `; its accent words read in ${t.words}` : t.use ? `; ${t.use} reads there` : '; a calmer background would help'}`, 'checks'));

const section = (title: string, lines: string[]) => (lines.length ? `${title}:\n${lines.map((l) => `- ${l}`).join('\n')}` : '');

export const applyEditTool: AgentTool<ApplyEditArgs> = {
  name: 'apply_edit',
  description: 'Apply edit operations to the working design. One call may hold many ops. The result lists what applied, what was skipped (locked or missing parts), invalid ops and any new layout errors.',
  schema: ApplyEditArgsSchema,
  label: (args) => (args.ops.length === 1 ? 'Applying 1 change' : `Applying ${args.ops.length} changes`),
  async run(args, s) {
    if (!args.ops.length) return textOutput('No operations given.');
    const before = s.draft.design;
    const textOps = s.polishing ? args.ops.filter((op) => isTextEdit(op, before)) : [];
    const highlight = new Map(args.ops.filter((op) => !textOps.includes(op)).map((op) => [op, dropsHighlight(op, before, s.message)] as const).filter(([, r]) => r !== null));
    const { ops, invalid } = toOperations(args.ops.filter((op) => !textOps.includes(op) && !highlight.has(op)), before, {
      iconSearch: (q) => iconCandidates(s.rt.icons, q, ICON_CANDIDATES),
    });
    invalid.unshift(...textOps.map((op) => ({ op, reason: POLISH_KEEPS_TEXT })), ...[...highlight].map(([op, reason]) => ({ op, reason: reason! })));
    const snap = s.draft.snapshot();
    // A part that is the same on several slides changes on all of them, as on the canvas, unless the user means this one only.
    const here = ONE_SLIDE_ONLY.test(s.message);
    const wish = askedFor(args.asked, s.message);
    const out = s.draft.apply(spread(before, ops, () => here), wish.asked ? () => true : undefined);
    const along = here ? [] : alongOn(before, out.applied as { id?: string }[]);
    const pages = [...new Set([...touchedPages(before, out.applied), ...touchedPages(s.draft.design, out.applied)])];
    const errors = out.applied.length ? await s.draft.newErrors(pages) : [];
    // An edit that puts content in the footer zone (y 1206–1286) is undone whole: the footer belongs to code.
    const intrusions = errors.filter((e) => e.check === 'footerClear');
    if (intrusions.length) {
      s.draft.restore(snap);
      return textOutput([
        `Rejected, nothing from this call was applied: ${FOOTER_MANAGED}. These parts would reach into the footer zone (y ${FOOTER_ZONE.top}–${FOOTER_ZONE.bottom}):`,
        untrusted(intrusions.map((e) => `${e.nodeId} "${e.nodeName}": ${e.message}`).join('\n'), 'checks'),
        'Keep content inside the usable area (y 64–1206): shrink or rebalance instead.',
        section('Invalid', invalid.map((i) => `${JSON.stringify(i.op)}: ${i.reason}`)),
      ].filter(Boolean).join('\n'));
    }
    s.skipped.push(...out.skipped);
    // One footer for all slides between the cover and the closing: code copies the change, the agent edits it once.
    const sheet = out.applied.length && !here ? await styleSheetOf(s.rt, s.projectId, s.draft.design, s.draft.sheet) : null;
    const footer = sheet ? footerOps(before, s.draft.design, sheet) : null;
    if (footer?.ops.length) s.draft.apply(footer.ops);
    const roles = out.applied.length ? await s.draft.newRoleProblems(before, out.applied) : [];
    const named = new Set(errors.filter((e) => e.check === 'contrast').map((e) => e.nodeId));
    const faint = out.applied.length ? (await s.draft.newHardToRead(pages)).filter((t) => !named.has(t.nodeId)) : [];
    const text = [
      section('Applied', out.applied.map((op) => describeOp(op, before))),
      along.length > 1 ? `The same part is on ${along.join(', ')}: changed on all of them.` : '',
      openedLine(out), wish.note,
      footer?.ops.length ? `The footer changed on ${footer.from}: code copied it to the other slides between the cover and the closing, each with its own page number.` : '',
      footer?.held.length ? `The user edited the footer of ${footer.held.join(', ')} by hand: left as it is.` : '',
      section('Skipped', out.skipped.map((k) => describeSkipped(k, before))),
      section('Invalid', invalid.map((i) => `${JSON.stringify(i.op)}: ${i.reason}`)),
      section('Warning, roleConsistency: texts of one role now differ in size or weight. Change the rest of the role too, unless the user asked for this one part only',
        roles.map((e) => untrusted(`${e.pageId}: ${problemLine(e)}`, 'checks'))),
      section('Hard to read now', faintLines(faint)),
      section('New layout errors', errors.map((e) => untrusted(`${e.pageId} ${e.check} ${e.nodeId} "${e.nodeName}": ${e.message}`, 'checks'))),
    ].filter(Boolean).join('\n\n');
    return textOutput(text || 'Nothing changed.');
  },
};
