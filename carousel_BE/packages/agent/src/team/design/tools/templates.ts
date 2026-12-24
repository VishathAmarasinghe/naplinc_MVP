import { FillTemplateArgsSchema, FindTemplatesArgsSchema, ReadTemplateArgsSchema, TEAM_LIMITS, type FillTemplateArgs, type FindTemplatesArgs, type ReadTemplateArgs } from '@vb/schema';
import { fillSlide, slideOf, templateText, type Template } from '@vb/templates';
import { contactSheet } from '@vb/measure/node';
import { recentLooks, RECENT_TEMPLATES } from '../../../look.ts';
import type { ImageRef } from '../../history.ts';
import type { TeamTool, ToolAnswer } from '../../loop.ts';
import { drawVersion } from '../page.ts';
import { currentOf, forSlide, sheetOf, type DesignCtx, type DesignWork } from '../state.ts';
import { loadTemplates, lookOf, templatesOf } from '../templates.ts';
import { progress } from '../progress.ts';
import { noReview, notYours } from './pages.ts';

/**
 * Templates as the designer uses them (docs/carousel-plan.md 3.3): it searches them, looks at single slides, and fills one
 * with approved words. Filling is a drawing like any other: the same checks, the same versions.
 */

/** Below this score a hit is called weak (docs/template-index.md): a first guess, to be measured. */
const WEAK_SCORE = 0.35;
const FIND_COLUMNS = 5;

/** Templates and previews are copied into the project once: the conversation holds paths, never image bytes. */
async function slidePicture(ctx: DesignCtx, slug: string, slideId: string): Promise<ImageRef | null> {
  const file = `source/templates/${slug}/${slideId}.png`;
  if (!(await ctx.rt.store.readProjectFile(ctx.s.projectId, file))) {
    const png = await ctx.rt.templates!.preview(slug, slideId);
    if (!png) return null;
    await ctx.rt.store.writeProjectFile(ctx.s.projectId, file, png);
  }
  return { file, detail: 'high', caption: `template ${slug}, slide ${slideId}, with its sample words` };
}

/** All slides of a template in one picture, in their order. */
async function rowPicture(ctx: DesignCtx, slug: string, slideIds: string[]): Promise<ImageRef | null> {
  const file = `source/templates/${slug}/row.png`;
  if (!(await ctx.rt.store.readProjectFile(ctx.s.projectId, file))) {
    const pngs = (await Promise.all(slideIds.map((id) => ctx.rt.templates!.preview(slug, id)))).flatMap((b) => b ?? []);
    if (!pngs.length) return null;
    await ctx.rt.store.writeProjectFile(ctx.s.projectId, file, await contactSheet(pngs, { columns: FIND_COLUMNS, factor: 3, gap: 16, ground: 128 }));
  }
  return { file, detail: 'high', caption: `template ${slug}, all its slides` };
}

const OFF = 'This carousel uses no templates: every look is your own design.';
const DOWN = 'The template search does not answer. Go on without it: plan three designs of your own.';

export function findTemplatesTool(ctx: DesignCtx): TeamTool<FindTemplatesArgs, DesignWork> {
  return {
    name: 'find_templates',
    description: 'Look through the studio\'s carousel templates for ideas, parts and whole looks. Use it for every carousel, before you plan: whole templates for a style, single slides for one problem ("compares two amounts"). While drawing, it finds single slides only. Describe the shape of the content or the style, never the topic. You get the best few with their pictures, their places for words and what they are not for. A weak match should not be filled, but may still give you an idea.',
    schema: FindTemplatesArgsSchema,
    label: (a) => (a.what === 'slides' ? 'Looking for slides to borrow from' : 'Looking for templates that fit'),
    run: async (args, w): Promise<ToolAnswer<DesignWork>> => {
      if (w.conceptId && args.what !== 'slides') return { text: 'The looks are planned. For an idea for this slide, search single slides (`what` "slides").' };
      const lib = ctx.rt.templates;
      if (!lib || lookOf(ctx).templates === 'none') return { text: OFF };
      const said = (t: string, or: string) => (t.trim().length >= 3 ? t.trim().slice(0, 500) : or);
      if (args.fits.trim().length < 3) return { text: 'Not searched: say in `fits` what the slides have to do.' };
      const used = new Set((await recentLooks(ctx.rt)).slice(0, RECENT_TEMPLATES).flatMap((r) => r.leader ?? []));
      const score = (n: number | null) => (n === null ? '' : ` Match ${n.toFixed(2)}${n < WEAK_SCORE ? ', weak' : ''}.`);
      if (args.what === 'slides') {
        const found = await lib.findSlides(said(args.fits, '')).catch((e: Error) => { console.warn(`[templates] ${e.message}`); return null; });
        if (!found) return { text: DOWN, patch: { searched: true }, metadata: { ranked: false } };
        const images = (await Promise.all(found.map((f) => slidePicture(ctx, f.template.slug, f.slide.id)))).flatMap((i) => i ?? []);
        return {
          text: found.length ? `Single slides, the best first:\n${found.map((f) => `- "${f.slide.id}" of the template "${f.template.slug}": ${f.slide.use}.${score(f.score)}`).join('\n')}\nRead one with read_template for its HTML. ${w.conceptId ? 'Take the idea and draw it in the style of your look.' : 'Take the idea, or borrow a part and name it in `origin`.'}` : 'Nothing was found.',
          images, patch: { searched: true }, metadata: { ranked: true, found: found.map((f) => `${f.template.slug}/${f.slide.id}`) },
        };
      }
      const n = ctx.s.storyline!.slides.length;
      const r = await lib.find({
        fits: said(args.fits, ''), style: said(args.style, 'any style'), useCases: said(args.useCases, 'any use'), feel: said(args.feel, 'any mood'),
        needs: { ...(args.contentShape ? { contentShape: args.contentShape } : {}) }, colors: { useBrand: !!lookOf(ctx).colors, family: [] },
      }).catch((e: Error) => { console.warn(`[templates] ${e.message}`); return null; });
      // Unranked templates are no answer to a question: better three designs of its own than one picked blindly.
      if (!r || (!r.ranked && lookOf(ctx).templates !== 'only')) return { text: DOWN, patch: { searched: true }, metadata: { ranked: false } };
      const found = r.found.filter((f) => !used.has(f.template.slug) || f.template.slug === lookOf(ctx).template).slice(0, TEAM_LIMITS.templatesFound);
      const loaded = await loadTemplates(ctx, found.map((f) => f.template.slug));
      const images = (await Promise.all(found.map((f) => rowPicture(ctx, f.template.slug, f.template.slides.map((s) => s.id))))).flatMap((i) => i ?? []);
      return {
        text: found.length
          ? `${r.ranked ? 'The best first.' : 'The search does not answer; these can work, in no order.'} This carousel has ${n} slides; an inner slide of a template can be used as often as you need it.\n\n${found.flatMap((f) => { const t = loaded.get(f.template.slug); return t ? [`${templateText(t)}\n${score(f.score).trim()}`.trim()] : []; }).join('\n\n')}\n\nThe pictures show sample words. Take ideas from any of them. Fill one only when its slides do what yours have to do and the words fit; then customise it.`
          : `Nothing fits${used.size ? ' that the user did not have in the last carousels' : ''}: make three designs of your own.`,
        images, patch: { searched: true }, metadata: { ranked: r.ranked, found: found.map((f) => f.template.slug) },
      };
    },
  };
}

/** Which slides to show: the ones asked for that exist, or the template's first inner slide. */
const slidesToShow = (t: Template, asked: string[]): string[] => {
  const ids = [...new Set(asked.map((x) => x.trim()))].filter((id) => slideOf(t, id));
  return (ids.length ? ids : [t.info.slides.middle[0]!.id]).slice(0, TEAM_LIMITS.templateSlides);
};

export function readTemplateTool(ctx: DesignCtx): TeamTool<ReadTemplateArgs, DesignWork> {
  return {
    name: 'read_template',
    description: 'Look closely at single slides of a template: a large picture and the HTML of each. Read a slide before you borrow a part from it, or draw a slide of your own in its look. Take the structure and redraw it in the style of your look; its colours are names (var(--accent)), so they become yours by themselves.',
    schema: ReadTemplateArgsSchema,
    label: (a) => `Looking at the template ${a.template.trim()}`,
    run: async (args): Promise<ToolAnswer<DesignWork>> => {
      if (!ctx.rt.templates || lookOf(ctx).templates === 'none') return { text: OFF };
      const t = (await loadTemplates(ctx, [args.template])).get(args.template.trim());
      if (!t) return { text: `There is no template "${args.template}". Search with find_templates.`, metadata: { found: false } };
      const ids = slidesToShow(t, args.slides);
      const images = (await Promise.all(ids.map((id) => slidePicture(ctx, t.slug, id)))).flatMap((i) => i ?? []);
      return { text: `${templateText(t, ids)}\n\n${ids.map((id) => `### ${id}\n\`\`\`html\n${t.html[id]!.trim()}\n\`\`\``).join('\n\n')}`, images, metadata: { found: true, template: t.slug, slides: ids } };
    },
  };
}

export function fillTemplateTool(ctx: DesignCtx): TeamTool<FillTemplateArgs, DesignWork> {
  return {
    name: 'fill_template',
    description: 'Make one slide from a slide of a template your look uses: the approved words go into its places. It counts as a drawing and is checked like one. Give every place its words, exactly as approved; a place you leave out disappears with its row. The name, the handle and the logo are filled in by code. Words longer than a place are refused: ask the content agent for shorter ones.',
    schema: FillTemplateArgsSchema,
    label: (a) => `Filling ${a.slideId} from the template ${a.template.trim()}`,
    run: async (args, w, { left }) => {
      const now = currentOf(w, args.slideId);
      const early = notYours(w, args.slideId) ?? (now ? noReview(args.review) : null);
      if (early) return { text: early };
      if (w.draws >= w.drawLimit) return { text: 'Not filled: your drawings are used up. Improve what is there with edit_page, or go back to a better version.' };
      const sheet = sheetOf(w);
      const mine = templatesOf(sheet.origin);
      const slug = args.template.trim();
      if (!mine.includes(slug)) return { text: `Not filled: this look ${mine.length ? `uses ${mine.map((m) => `"${m}"`).join(' and ')}, not "${slug}"` : 'is your own design and uses no template'}. Draw the slide with draw_page.` };
      const t = (await loadTemplates(ctx, [slug])).get(slug);
      if (!t) return { text: `Not filled: the template "${slug}" cannot be read now. Draw the slide with draw_page, in the style of the sheet.` };
      const leads = sheet.origin!.leader === slug;
      // The template's colours are made for the text colour of its own ground.
      const ground = sheet.backgrounds.find((b) => b.ink === 'ink');
      if (!ground) return { text: 'Not filled: no background of this look has text in var(--ink), which the template needs. Draw the slide with draw_page and borrow the part from its HTML (read_template).' };
      const { brand, logo } = ctx.rt;
      const out = fillSlide(t, args.templateSlide.trim(), { slots: args.slots, author: { name: brand.name, handle: brand.handle }, logo: logo ?? null }, { mark: leads });
      if (out.problems.length) {
        const long = out.problems.some((p) => /holds \d+ characters/.test(p));
        return { text: `Not filled:\n${out.problems.map((p) => `- ${p}`).join('\n')}\n${long ? (w.stage === 'slide' ? 'The words are fixed while the slides are drawn at the same time: use another slide of the template with more room, split the text over two places, or draw the slide yourself in this style.' : 'Ask the content agent for shorter words with message_content, naming the place and its limit; use another slide with more room; or draw the slide yourself. Never make the type smaller.') : ''} This did not count as a drawing.`.trim() };
      }
      const a = await drawVersion(ctx, w, {
        slideId: args.slideId, review: args.review, outcome: args.outcome, expect: args.expect, goals: args.goals, layoutPlan: `filled from ${slug}/${args.templateSlide.trim()}`, layout: args.layout, background: ground.name, html: out.html,
      }, 'draw', { filled: leads });
      if (!a.patch?.versions) return a;
      const { slide } = forSlide(ctx, args.slideId);
      const watch = t.info.agentNotes.watchOut;
      return { ...a, text: [
        `Filled ${args.slideId} (slide ${slide.index + 1}) from ${slug}/${args.templateSlide.trim()}.${out.left.length ? ` Left out: ${out.left.join(', ')}.` : ''}`,
        `What is drawn is still the template's own subject. ${leads ? `What makes the template itself stays: ${t.info.agentNotes.keep} Let it carry what these words say: change with edit_page what it shows and what stands on it, never take it out for plain boxes.` : 'Does it show what these words say? If not, redraw it with edit_page (replaceHtml) in the same style.'}${watch ? ` ${watch}` : ''}`,
        leads ? '' : 'It is borrowed: compare it with the other slides, and change its sizes, margin, corners and line width until it looks like one of them.',
        a.text, progress({ ...w, ...a.patch }, left),
      ].filter(Boolean).join('\n\n') };
    },
  };
}
