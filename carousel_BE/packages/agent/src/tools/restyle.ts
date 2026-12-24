import { restyleDesign } from '@vb/checks';
import { deepEqual, subtreeHasLock } from '@vb/ops';
import { FONT_ROLES, isFontLock, RestyleArgsSchema, type Design, type ElementNode, type Node, type Operation, type RestyleArgs, type StyleSheet } from '@vb/schema';
import { carouselNow } from '../edit/carousel.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { styleSheetOf } from '../review/problems.ts';
import { restyledSheet } from '../team/design/sheet.ts';
import { textOutput, type AgentTool } from './types.ts';

export const NO_SHEET = 'This design was made without a style sheet, so this tool cannot change it. Use apply_edit.';

type Any = Node & { style?: Record<string, string>; attrs?: Record<string, string>; color?: string; runs?: unknown; children?: Node[] };

/** Field by field, for a slide with parts the user edited by hand: those are skipped, everything else follows. */
function fieldOps(from: Node, to: Node): Operation[] {
  const [a, b] = [from as Any, to as Any];
  const keys = (x: 'style' | 'attrs') => [...new Set([...Object.keys(a[x] ?? {}), ...Object.keys(b[x] ?? {})])].filter((k) => a[x]?.[k] !== b[x]?.[k])
    .map((k): Operation => ({ op: 'set', id: a.id, path: `${x}.${k}`, ...(b[x]?.[k] === undefined ? {} : { value: b[x]![k] }) }));
  return [
    ...keys('style'), ...keys('attrs'), ...(a.color !== b.color ? [{ op: 'set' as const, id: a.id, path: 'color', value: b.color }] : []),
    ...(a.runs && !deepEqual(a.runs, b.runs) ? [{ op: 'setRuns' as const, id: a.id, runs: (b as ElementNode).runs! }] : []),
    ...(a.children ?? []).flatMap((c, i) => fieldOps(c, b.children![i]!)),
  ];
}

/** The change from one look to the next as operations, so it can be undone and what the user set by hand stays. */
export function restyleOps(design: Design, from: StyleSheet, to: StyleSheet): Operation[] {
  const next = restyleDesign(design, from, to);
  const colours = !deepEqual(design.tokens, to.tokens);
  const byHand = design.lockedTokens.some((t) => !isFontLock(t));
  return [
    ...(!colours ? [] : byHand
      ? Object.entries(to.tokens).filter(([k, v]) => design.tokens[k] !== undefined && design.tokens[k] !== v).map(([name, value]): Operation => ({ op: 'setToken', name, value, deriveVariants: false }))
      : [{ op: 'setTheme' as const, theme: to.theme, tokens: { ...design.tokens, ...to.tokens } }]),
    ...FONT_ROLES.filter((r) => !deepEqual(from.fonts[r], to.fonts[r])).map((role): Operation => ({ op: 'setFont', role, font: to.fonts[role] })),
    ...design.pages.flatMap((p, i): Operation[] => {
      const q = next.pages[i]!;
      return [
        ...(deepEqual(p.background, q.background) ? [] : [{ op: 'setBackground' as const, pageId: p.id, layers: q.background }]),
        ...(deepEqual(p.root, q.root) ? [] : subtreeHasLock(p.root) ? fieldOps(p.root, q.root) : [{ op: 'replace' as const, id: p.root.id, node: q.root }]),
      ];
    }),
  ];
}

/** The same words and drawings in a new style sheet, on every slide at once (docs/carousel-plan.md phase 3). Code does it: no model draws anything. */
export const restyleTool: AgentTool<RestyleArgs> = {
  name: 'restyle',
  description: 'Change the style sheet: colours, fonts, text sizes by job, line width, corners. Code applies it to every slide; words, drawings and places stay. Use it for "change the colour everywhere", "another title font", "bigger titles", "make it warmer". What the user set by hand stays.',
  schema: RestyleArgsSchema,
  label: (a) => `Restyling: ${a.summary}`,
  async run(args, s) {
    const design = s.draft.design;
    const now = await styleSheetOf(s.rt, s.projectId, design, s.draft.sheet);
    if (!now) return textOutput(NO_SHEET);
    const carousel = await carouselNow(s.rt, s.projectId, design);
    const titles = carousel?.story.slides.map((x) => x.title.text) ?? [];
    const { sheet, problems, notes } = restyledSheet(now, args, { brand: s.rt.brand, locked: design.lockedTokens, titles: titles.slice(1, -1), coverTitle: titles[0] ?? '' });
    if (problems.length) return textOutput(`Nothing was changed:\n${problems.map((p) => `- ${p}`).join('\n')}`);
    const ops = restyleOps(design, now, sheet);
    if (!ops.length) return textOutput(['The carousel looks like this already: nothing to change.', ...notes].join('\n'));
    const out = s.draft.apply(ops);
    s.draft.sheet = sheet;
    s.skipped.push(...out.skipped);
    const errors = await s.draft.newErrors(s.draft.design.pages.map((p) => p.id));
    const byHand = [...new Set(out.skipped.filter((k) => k.reason === 'locked').flatMap((k) => ('id' in k.op ? [k.op.id] : [])))];
    return textOutput([
      `Restyled ${s.draft.design.pages.length} slides: ${args.summary}`, ...notes,
      byHand.length ? `Edited by hand, so left as they are: ${byHand.join(', ')}.` : '',
      errors.length ? `New layout errors, fix them with apply_edit:\n${errors.map((e) => `- ${untrusted(`${e.pageId} ${e.nodeId} "${e.nodeName}": ${e.message}`, 'checks')}`).join('\n')}` : 'No new layout errors.',
    ].filter(Boolean).join('\n'));
  },
};
