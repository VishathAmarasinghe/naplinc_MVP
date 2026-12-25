import { createIdGen } from '@vb/converter';
import { findNode, groundOf } from '@vb/ops';
import { FOOTER_ZONE, LENDERS_MAX, PAGE_FOOTER_NAME, SHEET_LIMITS, walkNodes, type Design, type ElementNode, type LookChoices, type Node, type PlanDirectionsArgs, type SheetOrigin, type StyleLlm, type StyleSheet } from '@vb/schema';
import { hasSignature, SIGNATURE, slideOf, templateDraft, templateStyle, templateText, type Template } from '@vb/templates';
import { RECENT_TEMPLATES, type RecentLook } from '../../look.ts';
import { layerText } from '../../prompts/layerText.ts';
import { convertNode } from '../../nodes/convert.ts';
import { measureDesign } from '../../renderCtx.ts';
import type { DesignCtx } from './state.ts';

/** Templates in the hands of the design agent (docs/carousel-plan.md 3.3): which look may use which, and what it takes from it. */

type Direction = PlanDirectionsArgs['directions'][number];
export type Loaded = Map<string, Template>;

export const lookOf = (ctx: Pick<DesignCtx, 's'>): LookChoices => ctx.s.input.look ?? {};
/** Whether this run may use templates at all. */
export const mayUseTemplates = (ctx: DesignCtx): boolean => !!ctx.rt.templates && lookOf(ctx).templates !== 'none';

/** The templates named, by folder name; a name that is none is left out. A library that cannot be read is an empty one. */
export async function loadTemplates(ctx: DesignCtx, names: string[]): Promise<Loaded> {
  const lib = ctx.rt.templates;
  if (!lib || !mayUseTemplates(ctx)) return new Map();
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  const got = await Promise.all(wanted.map((n) => lib.load(n).catch((e: Error) => { console.warn(`[templates] ${n}: ${e.message}`); return null; })));
  return new Map(got.flatMap((t) => (t ? [[t.slug, t] as const] : [])));
}
export const templatesOf = (o: SheetOrigin | undefined): string[] => (o ? [...(o.leader ? [o.leader] : []), ...o.lenders.map((l) => l.from)] : []);

/** What makes the template that leads a look itself, and has to stay on its slides; null when none leads. */
export async function characterOf(ctx: DesignCtx, sheet: StyleSheet): Promise<string | null> {
  const leader = sheet.origin?.leader;
  return leader ? (await loadTemplates(ctx, [leader])).get(leader)?.info.agentNotes.keep ?? null : null;
}

/** Where a look comes from, with what cannot be used left out and named. The parts it really has decide the way, not the word for it. */
export function originOf(d: Direction, id: string, at: { loaded: Loaded; allowed: boolean }): { origin: SheetOrigin; problems: string[] } {
  const o = d.origin;
  const problems: string[] = [];
  const asked = o.leader.trim();
  const leader = (at.allowed && at.loaded.get(asked)) || null;
  if (!at.allowed && (asked || o.lenders.length)) problems.push(`${id}: this carousel uses no templates: make it your own design`);
  else if (asked && !leader) problems.push(`${id}: there is no template "${asked}": use one that find_templates or read_template showed you, or "" for your own design`);
  const known = at.allowed ? o.lenders.filter((l) => {
    const t = at.loaded.get(l.from.trim());
    if (t && slideOf(t, l.slide.trim())) return true;
    problems.push(`${id}: ${t ? `the template "${l.from}" has no slide "${l.slide}"` : `there is no template "${l.from}" to borrow from`}`);
    return false;
  }) : [];
  if (new Set(known.map((l) => l.from)).size > LENDERS_MAX || known.length > LENDERS_MAX) problems.push(`${id}: at most ${LENDERS_MAX} parts are borrowed, or the result is no longer one design`);
  const lenders = known.slice(0, LENDERS_MAX).map((l) => ({ from: l.from.trim(), slide: l.slide.trim(), part: l.part.trim(), why: l.why.trim() }));
  if (o.way === 'combined' && !lenders.length && !problems.length) problems.push(`${id}: a combined look names what is borrowed, in \`lenders\``);
  const way = lenders.length ? 'combined' : !leader ? 'own' : o.way === 'template' ? 'template' : 'template_look';
  return { origin: { way, leader: leader?.slug ?? null, lenders, why: o.why.trim() }, problems };
}

/** What the three looks together owe the user: one design of the agent's own, the template they named, and nothing they had just now. */
export function mixProblems(origins: { id: string; origin: SheetOrigin }[], look: LookChoices, recent: RecentLook[]): string[] {
  const out: string[] = [];
  const led = origins.filter((x) => x.origin.leader);
  if (look.templates === 'only') { if (led.length < origins.length) out.push(`the user wants templates only: every look is led by a template (${origins.filter((x) => !x.origin.leader).map((x) => x.id).join(', ')} ${origins.length - led.length === 1 ? 'is' : 'are'} not)`); }
  else if (!origins.some((x) => x.origin.way === 'own')) out.push('at least one look is your own design, with no template in it');
  if (look.template && !led.some((x) => x.origin.leader === look.template)) out.push(`the user asked for the template "${look.template}": one look is led by it`);
  const twice = led.find((x, i) => led.findIndex((y) => y.origin.leader === x.origin.leader) !== i);
  if (twice) out.push(`two looks are led by the template "${twice.origin.leader}": each has its own`);
  const last = recent.slice(0, RECENT_TEMPLATES).flatMap((r) => r.leader ?? []);
  for (const x of led) if (last.includes(x.origin.leader!) && x.origin.leader !== look.template) out.push(`${x.id}: the template "${x.origin.leader}" led one of the user's last carousels: choose another, so they do not look alike`);
  return out;
}

/** The style the designer wrote, with what the user chose and what the leading template fixes in place of its own. */
export function styleWith(raw: StyleLlm, t: Template | null, look: LookChoices, titleTop: number | null): StyleLlm {
  const from = t ? templateStyle(t) : null;
  const colors = look.colors ?? from?.colors;
  const fonts = { ...raw.fonts, ...from?.fonts };
  if (look.fonts?.heading) Object.assign(fonts, { heading: look.fonts.heading, secondary: look.fonts.heading, accent: look.fonts.heading });
  if (look.fonts?.body) fonts.body = look.fonts.body;
  return {
    ...raw, fonts, ...(colors ? { theme: 'own', colors: { bg: colors.bg, ink: colors.ink, accent: colors.accent, accent2: colors.accent2 ?? colors.accent } } : {}),
    ...(from && t ? {
      sizes: from.sizes, margin: from.margin, lineWidth: from.line, corner: from.corner, titleAlign: from.align, titleTop: titleTop ?? raw.titleTop,
      footer: hasSignature(t) ? 'the template\'s own row at the bottom, with the name and the handle' : 'none',
      // The template's slides are made for its plain ground. A second ground is for slides the designer draws.
      backgrounds: [{ use: `${t.info.name}'s own ground`, ink: 'ink' as const, layers: [{ type: 'solid' as const, color: '$bg', name: null, angle: null, from: null, to: null, gap: null, opacity: null, scale: null, fade: null, asset: null, focus: null }] }, ...raw.backgrounds.slice(1)],
      // Its slides have a way of their own from one to the next.
      running: null,
    } : {}),
  };
}
/** Problems of a style that code chose, not the designer: nothing it could correct. */
export const notTheirs = (t: Template | null, look: LookChoices) => (problem: string): boolean =>
  !(t && /^(sizes|fonts|colours|theme)\b/.test(problem)) && !(look.colors && /^(colours|theme)\b/.test(problem)) && !(look.fonts?.heading && /^fonts\.(heading|secondary|accent)\b/.test(problem)) && !(look.fonts?.body && /^fonts\.body\b/.test(problem));

/** What the user decided, as the designer reads it before planning. */
export function choicesText(ctx: DesignCtx): string[] {
  const look = lookOf(ctx);
  const said = [
    look.colors ? `their colours, on every look (code sets them): background ${look.colors.bg}, text ${look.colors.ink}, accent ${look.colors.accent}${look.colors.accent2 ? `, second accent ${look.colors.accent2}` : ''}. So let the looks differ in everything else` : '',
    look.fonts?.heading ? `their title font, on every look (code sets it): ${look.fonts.heading.family} ${look.fonts.heading.weight}` : '',
    look.fonts?.body ? `their text font, on every look (code sets it): ${look.fonts.body.family} ${look.fonts.body.weight}` : '',
    look.background ? `their background, on every slide of every look (code sets it): ${groundOf(look.background).map(layerText).join(', ')}. Name one background; the looks differ in everything else` : '',
    ctx.rt.photo ? 'their photo: plan a place for it beside their name on the closing slide' : '',
    ctx.rt.logo ? 'their logo: plan a calm place for it on the cover, and in the footer when it fits' : '',
  ].filter(Boolean);
  return said.length ? [`The user chose:\n${said.map((x) => `- ${x}`).join('\n')}`] : [];
}

/** Which templates this carousel may use, and what is asked of the three looks; nothing when there are none. */
export async function templatesTask(ctx: DesignCtx): Promise<string[]> {
  const look = lookOf(ctx);
  if (!ctx.rt.templates) return [];
  if (look.templates === 'none') return ['The user wants no templates: every look is your own design (`origin.way` "own").'];
  const named = look.template ? (await loadTemplates(ctx, [look.template])).get(look.template) : undefined;
  return [[
    look.templates === 'only' ? 'The user wants templates only: each of the three looks is led by another template.' : 'Every look is made in one of four ways, named in its `origin`: your own design, a template, a template\'s look with slides of your own, or several designs combined. At least one of the three is your own design, with nothing from a template.',
    look.templates === 'only' ? '' : 'Start with find_templates, before plan_directions: look for whole templates in a style that suits this subject, and for single slides that solve what these slides have to do. Open the best with read_template. Take ideas from them, borrow parts, or fill and customise one that fits; say in `origin.why` what you took from what you saw.',
    `When a template leads, name your layouts after its slides (for example "middle-step") where you will fill them. When looks are combined, one design leads and gives the style; at most ${LENDERS_MAX} parts are borrowed and redrawn in that style.`,
    named ? `The user asked for this template: one look is led by it.\n${templateText(named)}` : '',
  ].filter(Boolean).join(' ')];
}

/** Where the titles of the template's first inner slide really start, measured once: slides drawn beside it start there too. */
export async function measuredTitleTop(ctx: DesignCtx, t: Template): Promise<number | null> {
  const { rt, s } = ctx;
  try {
    const draft = templateDraft(t, { slides: [t.info.slides.middle[0]!.id] });
    const { design } = await convertNode(rt, s, { conceptId: t.slug, concept: undefined as never, draft, lost: [], reports: [], status: 'running', roundTrip: [] }, {}, { footer: false });
    if (!design) return null;
    const { m } = (await measureDesign(rt, s.projectId, { ...design, fonts: t.info.theme.fonts }))[design.pages[0]!.id]!;
    const head = m.nodes.filter((n) => n.kind === 'text' && !n.decoration && (n.role === 'headline' || n.role === 'title')).sort((a, b) => a.box.y - b.box.y)[0];
    return head ? Math.min(SHEET_LIMITS.titleTop[1], Math.max(SHEET_LIMITS.titleTop[0], Math.round(head.box.y))) : null;
  } catch { return null; }
}

/** What a designer needs to fill slides of the templates its look uses, with every task. */
export async function templatesForTask(ctx: DesignCtx, sheet: StyleSheet): Promise<string> {
  const o = sheet.origin;
  const loaded = await loadTemplates(ctx, templatesOf(o));
  if (!o || !loaded.size) return '';
  const leader = o.leader ? loaded.get(o.leader) : undefined;
  return [
    leader ? `This look is led by the template "${leader.slug}". Fill its slides with fill_template where one fits what the slide has to do and the length of its words${o.way === 'template' ? '; that is the way of this look' : ', and draw a slide of your own in its style where none does'}. What makes it itself stays on every slide, filled or drawn by you: ${leader.info.agentNotes.keep} After filling, its drawing still shows the template's own subject: keep this feature and let it carry your subject instead. Never replace it with plain boxes.` : '',
    ...(leader ? [templateText(leader)] : []),
    ...(leader && !sheet.footer ? [`On a slide you draw yourself, repeat the row in which the template shows the name, at the same place.`] : []),
    ...o.lenders.flatMap((l) => {
      const t = loaded.get(l.from);
      return t ? [`Borrowed from "${l.from}", slide ${l.slide}: ${l.part}. ${l.why} Look at it with read_template. Redraw it in the style of this carousel: its sizes, margin, corners, line width and footer. Take the part, not the look.\n${templateText(t, [l.slide])}`] : [];
    }),
    'A place holds only as many characters as it says. Words that are too long are shortened by the content agent (message_content), never by a smaller size.',
  ].filter(Boolean).join('\n\n');
}

// ── The row with the name ───────────────────────────────────────────────────────────────────────────────────────

type Boxed = ElementNode & { children?: Node[] };

/**
 * A filled slide's row with the name, as the page's footer: taken out of the flow and put at the same place, with an empty
 * space of its height left behind, so nothing moves. Code can then copy it to the slides drawn beside it, or put theirs here.
 */
export async function liftSignature(ctx: DesignCtx, design: Design): Promise<Design> {
  const page = design.pages[0]!;
  const row = [...walkNodes(page.root)].find((n) => n.name === SIGNATURE) as Boxed | undefined;
  if (!row || !findNode(design, row.id)) return design;
  const { m } = (await measureDesign(ctx.rt, ctx.s.projectId, design, [page.id]))[page.id]!;
  const box = m.nodes.find((n) => n.id === row.id && !n.itemId)?.box ?? { x: 88, y: FOOTER_ZONE.top + 30, w: 904, h: 40 };
  const ids = createIdGen(design.nextId);
  const placed = (n: number) => `${Math.round(n)}px`;
  const { 'margin-top': top, 'align-self': _a, position: _p, left: _l, right: _r, bottom: _b, ...style } = row.style ?? {};
  const inFlow = row.style?.position !== 'absolute';
  const space: Node = { id: ids.next('n'), tag: 'div', name: 'Footer space', role: 'decoration', style: { height: placed(box.h), 'flex-shrink': '0', ...(top ? { 'margin-top': top } : {}) } } as Node;
  const footer = { ...row, name: PAGE_FOOTER_NAME, style: { ...style, position: 'absolute', left: placed(box.x), top: placed(box.y), width: placed(box.w) } } as Node;
  const without = (n: Node): Node => {
    const kids = (n as Boxed).children;
    return kids ? { ...n, children: kids.flatMap((c) => (c === row ? (inFlow ? [space] : []) : [without(c)])) } as Node : n;
  };
  const root = without(page.root) as Boxed;
  return { ...design, nextId: ids.peek(), pages: [{ ...page, root: { ...root, children: [...(root.children ?? []), footer] } as typeof page.root }] };
}
