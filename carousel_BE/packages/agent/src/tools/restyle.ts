import { restyleDesign } from '@vb/checks';
import { alternateOf, deepEqual, paletteOps, subtreeHasLock } from '@vb/ops';
import {
  ALL_PALETTES, alternateTokens, FONT_ROLES, isFontLock, pageFonts, pageTokens, paletteTokens, RestyleArgsSchema,
  type Design, type ElementNode, type FontRole, type Node, type Operation, type RestyleArgs, type StyleSheet,
} from '@vb/schema';
import { carouselNow } from '../edit/carousel.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { sheetFor } from '../edit/madeSheet.ts';
import { restyledSheet } from '../team/design/sheet.ts';
import { faintLines } from './told.ts';
import { askedFor, heldTargets, openedLine } from './asked.ts';
import { textOutput, type AgentTool } from './types.ts';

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
export function restyleOps(design: Design, from: StyleSheet, to: StyleSheet, asked = false): Operation[] {
  const next = restyleDesign(design, from, to);
  const colours = !deepEqual(design.tokens, to.tokens);
  const byHand = !asked && design.lockedTokens.some((t) => !isFontLock(t));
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

/** Slides with colours or fonts of their own after a change for all: every second slide goes on alternating, the others follow. */
function ownLookOps(design: Design, to: StyleSheet, args: RestyleArgs, changed: { colours: boolean; fonts: FontRole[] }): { follow: Operation[]; ops: Operation[] } {
  const tokens = { ...design.tokens, ...to.tokens };
  const set = args.everySecond;
  const follow: Operation[] = [];
  const ops: Operation[] = [];
  design.pages.forEach((p, i) => {
    const kind = set === null ? alternateOf(design, p) : set !== 'off' && i % 2 ? set : null;
    const next = kind ? alternateTokens(tokens, kind) : null;
    if ((set !== null || (changed.colours && p.tokens)) && !deepEqual(p.tokens ?? null, next)) (set === null && kind ? follow : ops).push({ op: 'setPage', pageId: p.id, tokens: next });
    if (p.fonts && changed.fonts.some((r) => p.fonts![r])) {
      const left = Object.fromEntries(Object.entries(p.fonts).filter(([r]) => !changed.fonts.includes(r as FontRole)));
      ops.push({ op: 'setPage', pageId: p.id, fonts: Object.keys(left).length ? left : null });
    }
  });
  return { follow, ops };
}

const refused = (problems: string[]) => textOutput(`Nothing was changed:\n${problems.map((p) => `- ${p}`).join('\n')}`);

/** The same words and drawings in a new style sheet, on every slide at once (docs/carousel-plan.md phase 3). Code does it: no model draws anything. */
export const restyleTool: AgentTool<RestyleArgs> = {
  name: 'restyle',
  description: 'Change the style sheet: colours or a ready palette, fonts, text sizes by job, line width, corners, every second slide in other colours. Code applies it to every slide; words, drawings and places stay. With pageId, one slide gets colours or fonts of its own. Use it for "change the colour everywhere", "another title font", "bigger titles", "make it warmer". What the user set by hand stays, unless you quote the words that ask for it.',
  schema: RestyleArgsSchema,
  label: (a) => `Restyling: ${a.summary}`,
  async run(raw, s) {
    const wish = askedFor(raw.asked, s.message);
    const palette = raw.palette === null ? null : ALL_PALETTES.find((p) => p.slug === raw.palette!.trim().toLowerCase());
    const problems = [
      ...(palette === undefined ? [`There is no palette "${raw.palette}". The palettes are ${ALL_PALETTES.map((p) => p.slug).join(', ')}.`] : []),
      ...([raw.palette, raw.theme, raw.colors].filter((x) => x !== null).length > 1 ? ['Give only one of palette, theme and colors.'] : []),
      ...(raw.pageId !== null && (raw.sizes || raw.line !== null || raw.corner !== null || raw.everySecond) ? ['One slide can have its own colours and fonts. Sizes, lines, corners and "every second slide" are for the whole carousel; change a single part with apply_edit.'] : []),
    ];
    const start = s.draft.design;
    const page = raw.pageId === null ? null : start.pages.find((p) => p.id === raw.pageId);
    if (page === undefined) problems.push(`There is no slide "${raw.pageId}". The slides are ${start.pages.map((p) => p.id).join(', ')}.`);
    if (problems.length) return refused(problems);
    const args = raw;

    const all = await sheetFor(s.rt, s.projectId, start, s.draft.sheet);
    if (!all) return textOutput('The style of this carousel cannot be read, so this tool cannot change it. Use apply_edit.');
    const carousel = await carouselNow(s.rt, s.projectId, start);
    const titles = carousel.story.slides.map((x) => x.title.text);
    const now: StyleSheet = page ? { ...all, tokens: { ...all.tokens, ...pageTokens(start, page) }, fonts: { ...all.fonts, ...pageFonts(start, page) } } : all;
    const { sheet: made, problems: wrong, notes } = restyledSheet(now, args, { brand: s.rt.brand, locked: wish.asked || page ? [] : start.lockedTokens, titles: titles.slice(1, -1), coverTitle: titles[0] ?? '' });
    if (wrong.length) return refused(wrong);
    // A ready palette is taken as in the Colours panel. Colours the user chose stay, unless this is their wish.
    const kept = wish.asked || page ? [] : start.lockedTokens.filter((t) => !isFontLock(t));
    const ready = palette ? Object.fromEntries(Object.entries(paletteTokens(palette.colors)).filter(([t]) => !kept.includes(t))) : null;
    const sheet: StyleSheet = ready ? { ...made, theme: palette!.slug, tokens: { ...made.tokens, ...ready } as StyleSheet['tokens'] } : made;
    if (ready && kept.length) notes.push(`The user chose ${kept.join(', ')} by hand: kept.`);
    const colours = !deepEqual(now.tokens, sheet.tokens);
    const fonts = FONT_ROLES.filter((r) => !deepEqual(now.fonts[r], sheet.fonts[r]));

    // Colours written as fixed values that are those of the palette follow it from now on.
    const snap = s.draft.snapshot();
    if (colours || fonts.length || args.everySecond !== null) s.draft.apply([{ op: 'connect' }]);
    const design = s.draft.design;
    const own = page ? null : ownLookOps(design, sheet, args, { colours, fonts });
    const ops: Operation[] = page
      ? (colours || fonts.length ? [{ op: 'setPage', pageId: page.id, ...(colours ? { tokens: ready ?? sheet.tokens } : {}), ...(fonts.length ? { fonts: sheet.fonts } : {}) }] : [])
      : [
        ...(palette && colours && !kept.length ? paletteOps(design, palette.slug, palette.colors, 'all').filter((o) => o.op === 'setPalette' || o.op === 'setTheme') : []),
        // Drawn colours that are not in the palette stay as they are, as by hand; the rest is what else changed.
        ...restyleOps(design, palette && !kept.length ? { ...now, theme: sheet.theme, tokens: sheet.tokens, backgrounds: sheet.backgrounds } : now, sheet, wish.asked).filter((o) => !(palette && !kept.length && o.op === 'setTheme')), ...own!.ops,
      ];
    if (!ops.length && !own?.follow.length) { s.draft.restore(snap); return textOutput(['The carousel looks like this already: nothing to change.', ...notes, wish.note].filter(Boolean).join('\n')); }
    // A wish for the whole carousel opens its colours and fonts. What was set on one part by hand is left and named.
    const looks = new Set<Operation['op']>(['setTheme', 'setToken', 'setFont', 'setPage', 'setBackground']);
    const follow = new Set(own?.follow ?? []);
    const out = s.draft.apply([...ops, ...follow], (op) => follow.has(op) || (wish.asked && looks.has(op.op)));
    if (!page) s.draft.sheet = sheet;
    s.skipped.push(...out.skipped);
    const pages = page ? [page.id] : design.pages.map((p) => p.id);
    const errors = await s.draft.newErrors(pages);
    const named = new Set(errors.filter((e) => e.check === 'contrast').map((e) => e.nodeId));
    const faint = (await s.draft.newHardToRead(pages)).filter((t) => !named.has(t.nodeId));
    const byHand = heldTargets(out);
    return textOutput([
      out.applied.length ? `Restyled ${page ? page.id : `${pages.length} slides`}: ${args.summary}` : 'Nothing was changed.', ...notes, wish.note,
      openedLine({ opened: out.opened.filter((o) => !(o.op.op === 'setPage' && own?.follow.some((f) => f.op === 'setPage' && f.pageId === (o.op as { pageId: string }).pageId))) }),
      byHand.length ? `Edited by hand, so left as they are: ${byHand.join(', ')}.` : '',
      faint.length ? `Hard to read now:\n${faintLines(faint).map((l) => `- ${l}`).join('\n')}` : '',
      errors.length ? `New layout errors, fix them with apply_edit:\n${errors.map((e) => `- ${untrusted(`${e.pageId} ${e.nodeId} "${e.nodeName}": ${e.message}`, 'checks')}`).join('\n')}` : 'No new layout errors.',
    ].filter(Boolean).join('\n'));
  },
};
