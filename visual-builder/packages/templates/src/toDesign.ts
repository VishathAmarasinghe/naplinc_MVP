import { draftToDesign, type ConvertedDesign, type DraftToDesignArgs } from '@vb/converter';
import { paletteTokens, type DesignDraft, type DesignFonts, type PaletteColors, type TemplateSlide } from '@vb/schema';
import type { Template } from './load.ts';

export type TemplateAuthor = { name: string; handle: string };
export type TemplateDesignArgs = Pick<DraftToDesignArgs, 'ctx' | 'brand' | 'screenshot' | 'diff' | 'iconSearch' | 'assetIds'> & {
  /** Which layout; default the first. */
  layout?: string;
  /** The user's own colours or fonts instead of the template's. */
  colors?: PaletteColors;
  fonts?: DesignFonts;
  /** Whose post it is. Always give it for a user's post: without it the page shows the template's own name. */
  author?: TemplateAuthor;
};

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The layout with the author's name and handle in the places that show them. */
function withAuthor(html: string, layout: TemplateSlide, author: TemplateAuthor): string {
  let out = html;
  for (const [name, slot] of Object.entries(layout.slots)) {
    if (!slot.author) continue;
    const text = escapeHtml(author[slot.author]);
    out = out.replace(new RegExp(`(<[a-z0-9]+ data-name="${name}"[^>]*>)[^<]*`), (_, open: string) => open + text);
  }
  return out;
}

/** One layout as a page draft, with the template's theme or the user's. */
export function templateDraft(t: Template, opts: Pick<TemplateDesignArgs, 'layout' | 'colors' | 'author'> = {}): DesignDraft {
  const layout = opts.layout ? t.info.layouts.find((l) => l.id === opts.layout) : t.info.layouts[0];
  if (!layout) throw new Error(`template ${t.slug} has no layout "${opts.layout}"`);
  const html = t.html[layout.id]!;
  return {
    conceptId: t.slug, approach: 'free', theme: t.slug, tokens: paletteTokens(opts.colors ?? t.info.theme.colors), usedFactIds: [], round: 0,
    pages: [{ id: 'p1', background: [{ type: 'solid', color: '$bg' }], html: opts.author ? withAuthor(html, layout, opts.author) : html }],
  };
}

/** A template as an editable post. It holds its own copy of the theme: changing one post never changes another. */
export function templateToDesign(t: Template, args: TemplateDesignArgs): Promise<ConvertedDesign> {
  const { layout, colors, fonts, author, ...rest } = args;
  return draftToDesign(templateDraft(t, { ...(layout ? { layout } : {}), ...(colors ? { colors } : {}), ...(author ? { author } : {}) }), {
    ...rest, format: 'single', theme: t.slug, sources: [], facts: [], footer: false, fonts: { ...t.info.theme.fonts, ...fonts },
  });
}
