import { draftToDesign, type ConvertedDesign, type DraftToDesignArgs } from '@vb/converter';
import { paletteTokens, type DesignDraft, type DesignFonts, type PaletteColors, type TemplateSlide } from '@vb/schema';
import type { Template } from './load.ts';

export type TemplateDesignArgs = Pick<DraftToDesignArgs, 'ctx' | 'brand' | 'screenshot' | 'diff' | 'iconSearch' | 'assetIds'> & {
  /** Slide ids in order, a middle slide as often as needed. Default: every slide once. */
  slides?: string[];
  /** The user's own colours or fonts instead of the template's. */
  colors?: PaletteColors;
  fonts?: DesignFonts;
  /** Whose carousel it is. Always give it for a user's carousel: without it the slides show the template's own name. */
  author?: TemplateAuthor;
};

export type TemplateAuthor = { name: string; handle: string };

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The slide with the author's name and handle in the places that show them. */
function withAuthor(html: string, slide: TemplateSlide, author: TemplateAuthor): string {
  let out = html;
  for (const [name, slot] of Object.entries(slide.slots)) {
    if (!slot.author) continue;
    const text = escapeHtml(author[slot.author]);
    out = out.replace(new RegExp(`(<[a-z0-9]+ data-name="${name}"[^>]*>)[^<]*`), (_, open: string) => open + text);
  }
  return out;
}

/** The slides as page drafts, with the template's theme or the user's. */
export function templateDraft(t: Template, opts: Pick<TemplateDesignArgs, 'slides' | 'colors' | 'author'> = {}): DesignDraft {
  const { start, middle, end } = t.info.slides;
  const all: TemplateSlide[] = [start, ...middle, end];
  const ids = opts.slides ?? all.map((s) => s.id);
  for (const id of ids) if (!t.html[id]) throw new Error(`template ${t.slug} has no slide "${id}"`);
  return {
    conceptId: t.slug, approach: 'free', theme: t.slug, tokens: paletteTokens(opts.colors ?? t.info.theme.colors), usedFactIds: [], round: 0,
    pages: ids.map((id, i) => ({ id: `p${i + 1}`, background: [{ type: 'solid', color: '$bg' }], html: opts.author ? withAuthor(t.html[id]!, all.find((s) => s.id === id)!, opts.author) : t.html[id]! })),
  };
}

/** A template as an editable carousel. It holds its own copy of the theme: changing one carousel never changes another. */
export function templateToDesign(t: Template, args: TemplateDesignArgs): Promise<ConvertedDesign> {
  const { slides, colors, fonts, author, ...rest } = args;
  return draftToDesign(templateDraft(t, { ...(slides ? { slides } : {}), ...(colors ? { colors } : {}), ...(author ? { author } : {}) }), {
    ...rest, format: 'carousel', theme: t.slug, sources: [], facts: [], footer: false, fonts: { ...t.info.theme.fonts, ...fonts },
  });
}
