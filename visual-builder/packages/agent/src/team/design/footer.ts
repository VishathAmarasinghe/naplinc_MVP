import { sourceLabel } from '@vb/converter';
import { FOOTER_NAME, walkNodes, type CopySheet, type CopyText, type Design, type Node } from '@vb/schema';
import { claimsOf } from './gate.ts';
import type { DesignCtx } from './state.ts';

/**
 * The bottom of the page is the design agent's (owner, 2026-12-22): code draws no footer. Code gives it the words a
 * footer may hold (the brand's name and handle, and a source line made from the sources when the approved words have
 * none), lets them pass the word check like approved words, and holds one rule that is about truth, not taste: a page
 * that shows facts from a source says where they come from.
 */

/** Ids of the words code adds for a footer; never required, never reported as left out. */
export const FOOTER_WORD_IDS = { brand: 'footer-brand', handle: 'footer-handle', source: 'footer-source' } as const;

/** The name a part the agent called "Footer" gets: that name marks the footer code used to draw, which checks skip. */
export const AGENT_FOOTER_NAME = 'Page footer';

const word = (id: string, text: string, kind: CopyText['kind']): CopyText => ({ id, text, kind, required: false, factIds: [], note: '' });

/** The approved source lines, joined: the content agent's own words for where the facts come from. */
export const approvedSourceLine = (copy: CopySheet): string | null => copy.texts.filter((t) => t.kind === 'source').map((t) => t.text).join(' · ') || null;

/** The facts behind any of the approved words. */
const copyFacts = (copy: CopySheet) => [...new Set([copy.headline, ...copy.headlineOptions, ...copy.texts].flatMap((t) => t.factIds))];

export type FooterWords = {
  /** Extra allowed words, beside the approved ones. */
  texts: CopyText[];
  /** The source line the agent is told to use: the approved one, else the one code made; null when there is none. */
  sourceLine: string | null;
  /** What the designer's task says about them. */
  task: string;
};

export function footerWords(ctx: Pick<DesignCtx, 'rt' | 's'>): FooterWords {
  const { brand } = ctx.rt;
  const copy = ctx.s.copy!;
  const shows = brand.footer.showSource;
  const approved = shows ? approvedSourceLine(copy) : null;
  // Made from every fact behind the words: the page shows some of them, and which is the designer's choice.
  const made = shows && !approved ? sourceLabel(ctx.s.sources, copyFacts(copy), ctx.s.facts) : null;
  const texts = [
    ...(brand.name.trim() ? [word(FOOTER_WORD_IDS.brand, brand.name.trim(), 'small')] : []),
    ...(brand.handle.trim() ? [word(FOOTER_WORD_IDS.handle, brand.handle.trim(), 'small')] : []),
    ...(made ? [word(FOOTER_WORD_IDS.source, made, 'source')] : []),
  ];
  const sourceLine = approved ?? made;
  const named = texts.filter((t) => t.kind === 'small').map((t) => `"${t.text}"`);
  const task = [
    `The footer is yours to design, like the rest of the page; code adds nothing below it. A footer, or none, is your choice.${named.length ? ` Words it may use besides the approved ones: ${named.join(', ')}${made ? `, and the source line "${made}"` : ''}.` : ''}`,
    sourceLine ? `When the page shows facts from a source, the source line ${approved ? `"${approved}" (approved words)` : `"${made}"`} must be readable somewhere on it: the footer is the usual place, not the only one.` : '',
  ].filter(Boolean).join(' ');
  return { texts, sourceLine, task };
}

/** The approved words and the footer words together: what the page's words are checked against. */
export function pageCopy(ctx: Pick<DesignCtx, 'rt' | 's'>): CopySheet {
  const copy = ctx.s.copy!;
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
export function missingSource(ctx: Pick<DesignCtx, 'rt' | 's'>, design: Design): string | null {
  const copy = ctx.s.copy!;
  const { sourceLine } = footerWords(ctx);
  if (!sourceLine || copy.texts.some((t) => t.kind === 'source' && t.required)) return null;
  const { claims, showsSource } = claimsOf(design, pageCopy(ctx));
  if (showsSource) return null;
  const used = [...new Set(claims.flatMap((c) => c.factIds))];
  // An approved source line belongs to the words' facts; one code made, only to facts from a linked source.
  const needed = used.length > 0 && (!!approvedSourceLine(copy) || !!sourceLabel(ctx.s.sources, used, ctx.s.facts));
  return needed ? `The page shows facts from a source but not where they come from: put the source line "${sourceLine}" on the page where it can be read (the footer is the usual place).` : null;
}
