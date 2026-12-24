import { createIdGen, sourceLabel } from '@vb/converter';
import { BACKGROUND_INKS, FOOTER_NAME, FOOTER_ZONE, isFilledPage, PAGE_FOOTER_NAME, walkNodes, type CopySheet, type CopyText, type Design, type ElementNode, type LogoAsset, type Node, type SheetBackground } from '@vb/schema';
import { claimsOf } from './gate.ts';
import type { SlideCtx } from './state.ts';

/**
 * The footer is the design agent's (owner, 2026-12-22), and the same on every content slide (docs/carousel-plan.md 3.2):
 * it draws the footer once, on the first content slide, and code copies it to the others with their own page number.
 * Code gives it the words a footer may hold (the brand's name and handle, a swipe sign, and a source line made from the
 * sources when the approved words have none), lets them pass the word check like approved words, and holds one rule that is
 * about truth, not taste: a slide that shows facts from a source says where they come from.
 */

/** Ids of the words code adds for a footer; never required, never reported as left out. */
export const FOOTER_WORD_IDS = { brand: 'footer-brand', handle: 'footer-handle', swipe: 'footer-swipe', source: 'footer-source' } as const;

/** The name a part the agent called "Footer" gets: that name marks the footer code used to draw, which checks skip. */
export const AGENT_FOOTER_NAME = PAGE_FOOTER_NAME;

const word = (id: string, text: string, kind: CopyText['kind']): CopyText => ({ id, text, kind, required: false, factIds: [], note: '' });

const SWIPE = 'Swipe';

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

/** The number of a step as a slide may show it: "1", "01", "Step 1", "1/5", "Step 1 of 5". */
const STEP = /^\s*(?:step\s*)?0?(\d{1,2})(?:\s*(?:\/|of)\s*0?(\d{1,2}))?\s*[.:)]?\s*$/i;
/** Whether a text is the number of this slide's step: code counts the steps, so it needs no approval. */
export function isStepNumber(text: string, step: { n: number; of: number } | null): boolean {
  const m = step && STEP.exec(text);
  return !!m && Number(m[1]) === step.n && (!m[2] || Number(m[2]) === step.of);
}

/** The approved source lines, joined: the content agent's own words for where the facts come from. */
export const approvedSourceLine = (copy: CopySheet): string | null => copy.texts.filter((t) => t.kind === 'source').map((t) => t.text).join(' · ') || null;

/** The facts behind any of the approved words. */
const copyFacts = (copy: CopySheet) => [...new Set([copy.headline, ...copy.headlineOptions, ...copy.texts].flatMap((t) => t.factIds))];

/** How the user's logo is written. It is a picture of theirs: never redrawn, recoloured or cut. */
export function logoHow(logo: LogoAsset): string {
  const h = 56;
  return `<div data-name="Logo" data-image="${logo.asset}" style="width:${Math.round((h * logo.width) / logo.height)}px;height:${h}px"></div>, always in these proportions (${logo.width}×${logo.height}). Never redraw, recolour or cut it. When it does not read on the background, stand it on a small panel.`;
}

export type FooterWords = {
  /** Extra allowed words, beside the approved ones. */
  texts: CopyText[];
  /** The source line the agent is told to use: the approved one, else the one code made; null when there is none. */
  sourceLine: string | null;
  /** What the designer's task says about them. */
  task: string;
};

export function footerWords(ctx: Pick<SlideCtx, 'rt' | 's'>): FooterWords {
  const { brand } = ctx.rt;
  const { copy } = ctx.s;
  const shows = brand.footer.showSource;
  const approved = shows ? approvedSourceLine(copy) : null;
  // Made from every fact behind the words: the page shows some of them, and which is the designer's choice.
  const made = shows && !approved ? sourceLabel(ctx.s.sources, copyFacts(copy), ctx.s.facts) : null;
  const texts = [
    ...(brand.name.trim() ? [word(FOOTER_WORD_IDS.brand, brand.name.trim(), 'small')] : []),
    ...(brand.handle.trim() ? [word(FOOTER_WORD_IDS.handle, brand.handle.trim(), 'small')] : []),
    word(FOOTER_WORD_IDS.swipe, SWIPE, 'small'),
    ...(made ? [word(FOOTER_WORD_IDS.source, made, 'source')] : []),
  ];
  const sourceLine = approved ?? made;
  const named = texts.filter((t) => t.kind === 'small').map((t) => `"${t.text}"`);
  const { logo } = ctx.rt;
  const task = [
    logo ? `The user's logo goes on the cover, and into the footer when it fits: ${logoHow(logo)}` : '',
    `Words a footer may use besides the approved ones: ${named.join(', ')} and the page number.${made ? ` The source line is "${made}".` : ''}`,
    sourceLine ? `When the slide shows facts from a source, the source line ${approved ? `"${approved}" (approved words)` : `"${made}"`} must be readable on it, as a text of its own above the footer: the footer is copied to other slides, the source is not.` : '',
  ].filter(Boolean).join(' ');
  return { texts, sourceLine, task };
}

/** The approved words and the footer words together: what the page's words are checked against. */
export function pageCopy(ctx: Pick<SlideCtx, 'rt' | 's'>): CopySheet {
  const { copy } = ctx.s;
  const own = new Set([copy.headline, ...copy.headlineOptions, ...copy.texts].map((t) => t.id));
  return { ...copy, texts: [...copy.texts, ...footerWords(ctx).texts.filter((t) => !own.has(t.id))] };
}

/** A part the agent named "Footer" gets another name, so every check treats it as part of the page (it is). */
export function releaseFooterName(design: Design): Design {
  const rename = (n: Node): Node => {
    const t = n as Node & { children?: Node[] };
    const children = Array.isArray(t.children) ? t.children.map(rename) : undefined;
    const own = n.name === FOOTER_NAME;
    return own || (children && children.some((c, i) => c !== t.children![i])) ? ({ ...n, ...(own ? { name: AGENT_FOOTER_NAME } : {}), ...(children ? { children } : {}) } as Node) : n;
  };
  if (!design.pages.some((p) => [...walkNodes(p.root)].some((n) => n.name === FOOTER_NAME))) return design;
  return { ...design, pages: design.pages.map((p) => ({ ...p, root: rename(p.root) as typeof p.root })) };
}

/**
 * What blocks a page that shows facts from a source without saying where they come from, or null: the source line
 * the designer was given (footerWords). A required approved source line that is missing is said by the word check.
 */
export function missingSource(ctx: Pick<SlideCtx, 'rt' | 's'>, design: Design): string | null {
  const { copy } = ctx.s;
  const { sourceLine } = footerWords(ctx);
  if (!sourceLine || copy.texts.some((t) => t.kind === 'source' && t.required)) return null;
  const { claims, showsSource } = claimsOf(design, pageCopy(ctx));
  if (showsSource) return null;
  const used = [...new Set(claims.flatMap((c) => c.factIds))];
  // An approved source line belongs to the words' facts; one code made, only to facts from a linked source.
  const needed = used.length > 0 && (!!approvedSourceLine(copy) || !!sourceLabel(ctx.s.sources, used, ctx.s.facts));
  return needed ? `The page shows facts from a source but not where they come from: put the source line "${sourceLine}" on the page where it can be read (the footer is the usual place).` : null;
}

// ── One footer for every content slide ───────────────────────────────────────────────────────────────────────────

type Any = Node & { runs?: { text: string; color?: string }[]; children?: Node[]; style?: Record<string, string>; attrs?: Record<string, string>; color?: string };
const isFooter = (n: Node) => n.name === AGENT_FOOTER_NAME;

/** The footer group of a slide: a part of the page itself, named "Page footer". */
export const footerGroup = (design: Design): ElementNode | null => (design.pages[0]!.root.children?.find(isFooter) as ElementNode | undefined) ?? null;
/** The ids of a slide's footer and everything in it. */
export const footerPartIds = (design: Design): Set<string> => { const f = footerGroup(design); return new Set(f ? [...walkNodes(f)].map((n) => n.id) : []); };

/** Why the footer of the model slide cannot be copied to the others, or null. */
export function modelFooterProblem(design: Design, planned: string): string | null {
  const how = `the footer is one group directly in the root, data-name="${AGENT_FOOTER_NAME}", with position:absolute and its top at y ${FOOTER_ZONE.top} or lower`;
  const f = footerGroup(design);
  if (!f) {
    if ([...walkNodes(design.pages[0]!.root)].some(isFooter)) return `The part "${AGENT_FOOTER_NAME}" stands inside another part, so it cannot be copied to the other slides: ${how}.`;
    // Some slides of a template have no room for the row with the name; they are right without it.
    return planned && !isFilledPage(design.pages[0]!) ? `The footer of the style sheet is not on the slide (${planned}): ${how}. Code copies it to every other slide.` : null;
  }
  if (f.style?.position !== 'absolute') return `The footer cannot be copied to the other slides as it is: ${how}.`;
  return [...walkNodes(f)].some((n) => n.role === 'source') ? 'The source line stands inside the footer, which is copied to every slide: make it a text of its own above the footer.' : null;
}

/** The slide with the model's footer in place of its own: its own page number, and the words of its background. */
export function stampFooter(design: Design, model: { design: Design; index: number }, at: { index: number; total: number; background: SheetBackground; modelBackground: SheetBackground }): Design {
  const page = design.pages[0]!;
  const source = footerGroup(model.design);
  const others = (page.root.children ?? []).filter((n) => !isFooter(n));
  if (!source) return others.length === (page.root.children ?? []).length ? design : { ...design, pages: [{ ...page, root: { ...page.root, children: others } }] };
  const ids = createIdGen(design.nextId);
  const ink = at.background.ink;
  // On another ground the words and signs take that ground's text colour: the ones of the model may not read there.
  const move = ink !== at.modelBackground.ink;
  const recolour = (v: string) => (move ? v.replace(new RegExp(`(var\\(--|\\$)(?:${[...BACKGROUND_INKS, 'ink-muted', 'accent2', 'accent'].join('|')})(?![\\w-])`, 'g'), `$1${ink}`) : v);
  const copy = (n: Node): Node => {
    const x = n as Any;
    const text = (x.runs ?? []).map((r) => r.text).join('');
    const own = Array.isArray(x.runs) && isPageNumber(text, { index: model.index, total: at.total });
    return {
      ...x, id: ids.next('n'),
      ...(x.style ? { style: Object.fromEntries(Object.entries(x.style).map(([k, v]) => [k, recolour(v)])) } : {}),
      ...(x.attrs ? { attrs: Object.fromEntries(Object.entries(x.attrs).map(([k, v]) => [k, recolour(v)])) } : {}),
      ...(x.color ? { color: recolour(x.color) } : {}),
      ...(x.runs ? { runs: own ? [{ ...x.runs[0]!, text: pageNumberFor(text, at.index + 1) }] : x.runs.map((r) => (r.color ? { ...r, color: recolour(r.color) } : r)) } : {}),
      ...(x.children ? { children: x.children.map(copy) } : {}),
    } as Node;
  };
  const footer = copy(source);
  return { ...design, nextId: ids.peek(), pages: [{ ...page, root: { ...page.root, children: [...others, footer] } }] };
}

/** The same number text for another slide: "03 / 07" stays in its form. `total`: how many slides there are now. */
export const pageNumberFor = (text: string, n: number, total?: number): string => {
  const pad = (zero: string, v: number) => (zero || /^\s*0\d/.test(text) ? String(v).padStart(2, '0') : String(v));
  const m = PAGE_OF.exec(text);
  if (m) return `${m[1]}${pad(m[2]!, n)}${m[4]}${total === undefined ? `${m[5]}${m[6]}` : pad(m[5]!, total)}${m[7]}`;
  const one = PAGE_ALONE.exec(text)!;
  return `${one[1]}${pad(one[2]!, n)}${one[4]}`;
};
