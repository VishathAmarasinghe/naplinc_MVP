import { z } from 'zod';
import { getBlock, validateBlockData } from '@vb/blocks';
import { libraryPayload } from '@vb/library';
import {
  allowlistShortForPrompt, BackgroundLayerSchema, FOOTER_NOTE_MAX_CHARS, FOOTER_NOTE_MAX_WORDS, LAYOUT_PLAN_MAX_CHARS, untrusted, BLOCK_NAMES, BlockNodeSchema, DesignLlmSchema, themeTokens,
  type BackgroundLayer, type BackgroundLayerLlm, type BlockName, type BlockNode, type Brief, type BrandKit, type Concept, type DesignDraft, type DesignLlm,
} from '@vb/schema';
import type { BranchPicture, BranchState, GraphState, NodeCtx } from '../graph/types.ts';
import { examplesForPrompt, pickOtherFamily } from '../prompts/examples.ts';
import { assertFilled, conceptUsesBlock, NO_BLOCK_LINE, platformVars } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { avoidList, brandVars, JUMBO_USE, skillText } from '../skills/fill.ts';
import { factsForPrompt, libraryForPrompt, mustIncludeForPrompt, libraryReader } from './concepts.ts';
import { familyOf } from './conceptsDiffer.ts';

export const PAGE_SEPARATOR = '\n<!-- page -->\n';

/** Text-on-fill pairs from the tokens: `on-x` goes on `x`; ink goes on bg and panel. */
export function onColourPairs(tokens: Record<string, string>): string[] {
  const pairs = Object.keys(tokens).filter((k) => k.startsWith('on-') && tokens[k.slice(3)]).map((k) => `var(--${k}) on var(--${k.slice(3)})`);
  for (const fill of ['bg', 'panel']) if (tokens[fill] && tokens.ink) pairs.push(`var(--ink) on var(--${fill})`);
  return pairs;
}

/** Theme lines of the brand kit: the theme's colour tokens with their on-colour pairs. */
export function themeForPrompt(brand: BrandKit, theme = brand.defaultTheme): string {
  const tokens = themeTokens(brand, theme);
  return [
    `Colour tokens (theme "${theme}"; use as var(--name)): ${Object.entries(tokens).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    `Text on a filled shape: ${onColourPairs(tokens).join('; ')}.`,
  ].join('\n');
}

/** The brand kit without its colours (fonts, type scale, spacing, margins, radius): the same for every concept. */
export function brandKitForPrompt(brand: BrandKit): string {
  const body = brand.fonts.body;
  const heading = brand.fonts.heading;
  return [
    `Brand: ${brand.name}.`,
    `Fonts: headings "${heading.family}" (weights ${heading.weights.join(', ')}), body "${body.family}" (weights ${body.weights.join(', ')}). Use only these weights.`,
    `Document defaults: body text ${brand.typeScale.body}px "${body.family}" with line-height ${brand.lineHeight.body}; h1, h2, h3 use "${heading.family}" with line-height ${brand.lineHeight.heading}; text colour var(--ink).`,
    `Type scale (px): ${Object.entries(brand.typeScale).map(([k, v]) => `${k} ${v}${k === 'jumbo' ? ` (${JUMBO_USE})` : ''}`).join(', ')}. Minimum body size ${brand.minBody}px.`,
    `Spacing unit ${brand.spacing.unit}px; page margin ${brand.spacing.margin}px. Corner radius: small ${brand.radius.small}px, medium ${brand.radius.medium}px, large ${brand.radius.large}px.`,
    'The colour tokens of this concept\'s theme are under "This post" near the end.',
  ].join('\n');
}

/** The brand kit section of the design prompts: theme tokens with their on-colour pairs, fonts, type scale, spacing, margins, radius. */
export function brandForPrompt(brand: BrandKit, theme = brand.defaultTheme): string {
  const kit = brandKitForPrompt(brand).split('\n').slice(0, -1);
  return [kit[0]!, themeForPrompt(brand, theme), ...kit.slice(1)].join('\n');
}

/** The brand theme a concept's direction picks (vb4 P2.3); the default for a v3 concept or a theme the brand does not have. */
export function conceptTheme(brand: BrandKit, concept: Pick<Concept, 'direction'> | null | undefined): string {
  const t = concept?.direction?.theme;
  return t && brand.themes[t] ? t : brand.defaultTheme;
}

export type DesignPromptNode = 'design' | 'design_page' | 'restyle' | 'fix' | 'fallback' | 'revise';
export type DesignPromptOpts = {
  /** Platform slug (brief or run input). */
  platform?: string;
  /** The concept being drawn: picks the examples and decides whether the block catalogue is included. */
  concept?: Pick<Concept, 'approach' | 'visual' | 'archetype' | 'direction'> | null;
  /** The theme whose tokens the designer sees; default: the concept's (vb4 P2.3). */
  theme?: string;
  /** Include the block catalogue even without a block concept (a restyle of a design that holds blocks). */
  blocks?: boolean;
  /** The post is a carousel: carousel.md goes in before the task section (vb4 P7.1). */
  carousel?: boolean;
  /** Values for the task section's own placeholders (fix: round, maxRounds). */
  vars?: Record<string, string>;
};

/**
 * Placeholders whose value changes from one branch or run to the next. In the rules text they become a fixed pointer, and
 * their value goes in the "This post" section near the end, so every design call of every run starts with the same long
 * text and the provider's prompt cache serves it (vb4 P1.4).
 */
const RUN_VARS = {
  platform: 'social',
  platformNotes: 'The platform and its notes are under "This post" near the end.',
  blockSection: 'The block catalogue, when this concept uses a block, is under "This post" near the end.',
} as const;

/**
 * The design system prompt (SYSTEM-CHANGES §3, vb4 P1.4), in this order: first what every branch, run and fix call
 * shares — design.md with the brand values and the design skill filled in, the short allow-list, the brand kit — then
 * "This post": the platform and its notes, the block catalogue (only when the concept uses a block) and one example;
 * then the task section (design_page, restyle, fix or fallback).
 */
export function designSystemPrompt(rt: Runtime, node: DesignPromptNode = 'design', opts: DesignPromptOpts = {}): { version: string; text: string } {
  const rules = rt.prompts.load('design');
  const extra = node === 'design' ? null : rt.prompts.load(node);
  const carousel = opts.carousel || node === 'design_page' ? rt.prompts.load('carousel') : null;
  // design.md shows {{avoidList}} itself, so the skill goes in without its Avoid section (vb4 P2.5: the list appears once).
  const skill = skillText(rt, 'social-post-design', { withoutAvoidSection: true });
  const withBlocks = node === 'fallback' || opts.blocks === true || conceptUsesBlock(opts.concept);
  const platform = platformVars(rt, opts.platform);
  const shared = { ...brandVars(rt.brand), designSkill: skill.text, avoidList: avoidList(rt) };
  const theme = opts.theme && rt.brand.themes[opts.theme] ? opts.theme : conceptTheme(rt.brand, opts.concept);
  const examples = designExamples(rt) === 'other-family' ? pickOtherFamily(rt.prompts.examples(), familyOf(opts.concept ?? {})) : [];
  const thisPost = '## This post\n' + [
    `Platform: ${platform.platform}. ${platform.platformNotes}`,
    themeForPrompt(rt.brand, theme),
    withBlocks ? `Block catalogue (data shapes the blocks validate):\n${blocksForPrompt()}` : NO_BLOCK_LINE,
    ...(examples.length ? [`A quality bar from another topic and another layout (study the craft only; never reuse its words, numbers or layout):\n${examplesForPrompt(examples)}`] : []),
  ].join('\n\n');
  const text = [
    rt.prompts.fill(rules.text.trim(), { ...shared, ...RUN_VARS }),
    allowlistShortForPrompt(),
    `## Brand kit\n${brandKitForPrompt(rt.brand)}`,
    thisPost,
    ...(carousel ? [carousel.text.trim()] : []),
    ...(extra ? [rt.prompts.fill(extra.text.trim(), { ...shared, ...platform, ...opts.vars })] : []),
  ].join('\n\n');
  const version = [rules.version, ...(carousel ? [`carousel@${carousel.version}`] : []), ...(extra ? [`${node}@${extra.version}`] : []), skill.tag].join('+');
  return { version, text: assertFilled(text, `${node} system prompt`) };
}

/** models.json `designExamples` of the design node (vb4 P2.2): 'none' unless set. */
function designExamples(rt: Runtime): 'none' | 'other-family' {
  const step = rt.modelsConfig.nodes['design'];
  return typeof step === 'object' && step.designExamples ? step.designExamples : 'none';
}

type BlockJson = { block: BlockName; design: string; palette?: string; data: unknown };

/** One paragraph per block plus example data in the exact JSON shape the block validates. */
export function blocksForPrompt(): string {
  return BLOCK_NAMES.map((name) => {
    const def = getBlock(name);
    return `- ${name} (designs: ${def.designs.join(', ')}): ${def.description}\n  Example: ${JSON.stringify({ block: name, design: def.designs[0], data: def.sample })}`;
  }).join('\n');
}

/**
 * List items the model left without an id get i1, i2 … (ids are bookkeeping, not design), a field that may be null and was
 * left out is null, and a `palette` that is not a name is dropped: models often write the theme's colours as an object
 * there, and without a name the block takes the brand palette. Invalid JSON is returned as is.
 */
export function normaliseBlockJson(json: string): string {
  let o: Partial<BlockJson> | null;
  try { o = JSON.parse(json) as Partial<BlockJson>; } catch { return json; }
  if (!o || typeof o !== 'object' || !(BLOCK_NAMES as readonly string[]).includes(String(o.block)) || !o.data || typeof o.data !== 'object') return json;
  if (typeof o.palette !== 'string') delete o.palette;
  const def = getBlock(o.block as BlockName);
  if (def.schema instanceof z.ZodObject) {
    const data = o.data as Record<string, unknown>;
    for (const [k, field] of Object.entries(def.schema.shape as Record<string, z.ZodTypeAny>)) if (data[k] === undefined && field.isNullable()) data[k] = null;
  }
  const lists = Object.keys(def.lists);
  const at = (path: string) => path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), o!.data);
  const items = lists.flatMap((path) => { const v = at(path); return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[] : []; });
  const used = new Set(items.map((x) => x['id']).filter((x): x is string => typeof x === 'string' && x !== ''));
  let n = 1;
  for (const item of items) {
    if (typeof item['id'] === 'string' && item['id'] !== '') continue;
    while (used.has(`i${n}`)) n++;
    item['id'] = `i${n}`;
    used.add(`i${n}`);
  }
  return JSON.stringify(o);
}

/** The problem with one page's blockJson, or null. */
export function blockJsonProblem(json: string): string | null {
  let v: unknown;
  try { v = JSON.parse(json); } catch { return 'blockJson is not valid JSON'; }
  const o = v as Partial<BlockJson> | null;
  if (!o || typeof o !== 'object' || typeof o.block !== 'string') return 'blockJson needs {"block", "design", "data"}';
  if (!(BLOCK_NAMES as readonly string[]).includes(o.block)) return `unknown block "${o.block}"`;
  if (typeof o.design !== 'string') return `block ${o.block}: design is missing`;
  const problem = validateBlockData(o.block as BlockName, o.data);
  return problem ? `block ${o.block}: ${problem}` : null;
}

/** Models sometimes write the string "null" or "" for an unused field. */
export const present = (v: string | null): string | null => (v === null || v.trim() === '' || v.trim() === 'null' ? null : v);
/** Block data is a JSON object; other text beside html is stray prose (seen live), so the page is its html. */
const strayBlockJson = (html: string | null, blockJson: string | null) => html !== null && blockJson !== null && !/^\s*(```(json)?\s*)?\{/.test(blockJson);
const cleanPage = (p: DesignLlm['pages'][number]) => {
  const html = present(p.html);
  const blockJson = present(p.blockJson);
  return { ...p, html, blockJson: strayBlockJson(html, blockJson) ? null : blockJson };
};

/** Block validation for the model client's check(), so a bad block goes through its one repair call. */
export function designProblems(d: DesignLlm): string | null {
  const problems: string[] = [];
  d.pages.map(cleanPage).forEach((p, i) => {
    if (p.html === null && p.blockJson === null) problems.push(`pages.${i}: each page needs html or blockJson`);
    if (p.blockJson !== null) {
      const problem = blockJsonProblem(normaliseBlockJson(p.blockJson));
      if (problem) problems.push(`pages.${i}.blockJson: ${problem}`);
    }
  });
  if (!problems.length) return null;
  const block = problems.some((x) => x.includes('blockJson'));
  return problems.join('; ') + (block ? '. Fix the block data, or if this content does not fit the block (for example the approved facts have no numbers for it), give the page as html instead and set blockJson to null.' : '');
}

function colour(v: string | null): string | null {
  if (!v) return null;
  const t = v.trim();
  const m = t.match(/^var\(--([\w-]+)\)$/);
  if (m) return `$${m[1]}`;
  if (/^\$[\w-]+$/.test(t) || /^#[0-9a-fA-F]{6}$/.test(t)) return t;
  return null;
}

/** "0.5,0.4" → the point to keep in view; the centre when it is missing or unreadable. */
function focusOf(v: string | null): { x: number; y: number } {
  const [x, y] = (v ?? '').split(',').map((n) => (n.trim() === '' ? NaN : Number(n)));
  const at = (n: number | undefined) => (n !== undefined && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);
  return { x: at(x), y: at(y) };
}

/**
 * The model's background layers, without the ones it filled with nonsense. A page always gets a base colour: without one
 * it is drawn on white, and the theme's light text disappears (live run 2026-12-20, a carousel's last page).
 */
export function toBackground(layers: BackgroundLayerLlm[]): BackgroundLayer[] {
  const out: BackgroundLayer[] = [];
  for (const l of layers) {
    const candidate = l.type === 'solid' ? { type: 'solid', color: colour(l.color) }
      : l.type === 'gradient' ? { type: 'gradient', angle: l.angle ?? 180, from: colour(l.from), to: colour(l.to) }
        : l.type === 'dots' ? { type: 'dots', gap: l.gap, color: colour(l.color), opacity: l.opacity }
          : l.type === 'image' ? { type: 'image', asset: present(l.asset), focus: focusOf(l.focus) }
            : { type: 'overlay', color: colour(l.color), opacity: l.opacity };
    const r = BackgroundLayerSchema.safeParse(candidate);
    if (r.success) out.push(r.data);
  }
  return out.some((l) => l.type === 'solid' || l.type === 'gradient' || l.type === 'image') ? out : [{ type: 'solid', color: '$bg' }, ...out];
}

export function toBlockNode(json: string): BlockNode {
  const o = JSON.parse(normaliseBlockJson(json)) as BlockJson;
  return BlockNodeSchema.parse({ id: 'block', type: 'block', block: o.block, design: o.design, ...(o.palette ? { palette: o.palette } : {}), data: o.data }) as BlockNode;
}

/** The model's footer note, or undefined when empty or over the limit (≤ 5 words, ≤ 32 characters): a long note would crowd the footer. */
export function cleanFooterNote(v: string | null | undefined): string | undefined {
  const t = present(v ?? null)?.replace(/\s+/g, ' ').trim();
  if (!t) return undefined;
  if (t.length > FOOTER_NOTE_MAX_CHARS || t.split(' ').length > FOOTER_NOTE_MAX_WORDS) return undefined;
  return t;
}

/** What code writes in the footer of every carousel page but the last. */
export const SWIPE_NOTE = 'Swipe →';
const SWIPE = /\bswipe\b/i;

/**
 * A carousel's footer notes, set by code (vb4 P7.1): the swipe cue on every page that has a next one (a model's own
 * swipe line stays), never on the last. The page plan tells how many pages there will be while only the cover exists.
 */
export function withSwipeNotes(draft: DesignDraft): DesignDraft {
  const total = Math.max(draft.pages.length, draft.pagePlan?.length ?? 0);
  if (total < 2) return draft;
  return {
    ...draft,
    pages: draft.pages.map((p, i) => {
      const { footerNote, ...rest } = p;
      const swipes = footerNote !== undefined && SWIPE.test(footerNote);
      const note = i < total - 1 ? (swipes ? footerNote : SWIPE_NOTE) : swipes ? undefined : footerNote;
      return { ...rest, ...(note ? { footerNote: note } : {}) };
    }),
  };
}

/** DesignLlm pages → DesignDraft pages with ids p1… (blockJson parsed into a block node; layoutPlan clipped; footerNote cleaned). */
export function toDraftPages(pages: DesignLlm['pages'], firstPage = 1): DesignDraft['pages'] {
  return pages.map(cleanPage).map((p, i) => {
    const plan = p.layoutPlan.trim().slice(0, LAYOUT_PLAN_MAX_CHARS);
    const note = cleanFooterNote(p.footerNote);
    return {
      id: `p${firstPage + i}`,
      ...(p.blockJson ? { block: toBlockNode(p.blockJson) } : { html: p.html ?? '' }),
      background: toBackground(p.background),
      ...(plan ? { layoutPlan: plan } : {}),
      ...(note ? { footerNote: note } : {}),
    };
  });
}

/** concepts/<id>/layout-plan.md: each page's layoutPlan, for fix rounds and for people reading the run. */
export function layoutPlanText(pages: DesignDraft['pages']): string {
  return pages.map((p) => `## ${p.id}\n${p.layoutPlan ?? '(none)'}`).join('\n\n') + '\n';
}

export function draftHtml(pages: DesignDraft['pages']): string {
  return pages.map((p) => p.html ?? `${p.headline ? `<h1 data-role="headline">${p.headline.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</h1>` : ''}<div data-block='${JSON.stringify(p.block ? { block: p.block.block, design: p.block.design, data: p.block.data } : {}).replace(/'/g, '&#39;')}'></div>`).join(PAGE_SEPARATOR);
}

/**
 * The brief, every field, for the design prompts. Items come from the user's input, so they are data. A carousel's pages
 * share the items: told that every item appears on "the page", the model put the whole list on each one.
 */
export function briefForPrompt(rt: Runtime, brief: Brief, carousel = false): string {
  return [
    `Brief (${platformVars(rt, brief.platform).platform}): audience ${brief.audience}. Core message: "${brief.coreMessage}". Angle: ${brief.angle}. Tone: ${brief.tone}. Content shape: ${brief.contentShape}.`,
    brief.items?.length ? `Items (${carousel ? 'the carousel covers them across its pages: a page shows only the items its own message names' : 'every one appears on the page'}):\n${untrusted(brief.items.map((x) => `- ${x}`).join('\n'), 'brief_items')}` : '',
    brief.hookOptions.length ? `Hook options: ${brief.hookOptions.map((h) => `"${h.text}" (${h.basis})`).join('; ')}.` : '',
    mustIncludeForPrompt(brief.mustInclude, carousel),
  ].filter(Boolean).join('\n\n');
}

/** The concept's picture: the asset to place, or that there is none and what carries the page instead (vb4 P3.3). */
function pictureForPrompt(imageBrief: string | null, picture?: BranchPicture): string {
  if (!picture) return imageBrief ? `Image: ${imageBrief}` : '';
  if (!picture.assetId) return 'There is no picture for this concept. Where the wireframe or the bold move shows one, use type, icons or a diagram instead; keep the rest of the direction.';
  return `Generated image ${picture.assetId} (${picture.width}×${picture.height} px, attached): ${picture.alt}\nIt carries the page: place it with data-image="${picture.assetId}", or as an \`image\` background layer with asset "${picture.assetId}". Use it once, and no other picture.`;
}

/** The chosen concept: idea, headline and its whole art direction (vb4 P2.1); a v3 concept file still shows its layout fields. */
export function conceptForPrompt(c: Concept, picture?: BranchPicture): string {
  const d = c.direction;
  return [
    `Concept ${c.id}: strategy ${c.strategy}, approach ${c.approach}${c.block ? `, block ${c.block}` : ''}.`,
    `Idea: ${c.idea}`,
    `Headline: "${c.headline}"`,
    ...(d ? [
      `Direction: family ${d.family}, theme ${d.theme}, material ${picture && !picture.assetId ? 'type, icons or a diagram' : d.material}.`,
      `Type: ${d.type}`,
      `Wireframe:\n${d.wireframe}`,
      `Bold move: ${d.boldMove}`,
      pictureForPrompt(d.imageBrief, picture),
      d.avoid ? `Avoid: ${d.avoid}` : '',
    ] : [
      c.archetype ? `Archetype: ${c.archetype}` : '',
      c.structure?.length ? `Structure, top to bottom:\n${c.structure.map((z) => `- ${z.zone} (${Math.round(z.share * 100)}% of the height): ${z.holds}`).join('\n')}` : '',
      c.itemTreatment ? `Item treatment: ${c.itemTreatment}` : '',
      c.visual ? `Visual: ${c.visual}` : '',
    ]),
    c.borrows.length ? `Borrows: ${c.borrows.map((x) => `${x.itemId}: ${x.what}`).join('; ')}. New idea: ${c.newIdea}` : (c.newIdea ? `New idea: ${c.newIdea}` : ''),
  ].filter(Boolean).join('\n');
}

/** A stored picture's preview, for the designer to look at; null when it cannot be read. */
async function assetPreview(rt: Runtime, projectId: string, assetId: string): Promise<Buffer | null> {
  const asset = (await rt.store.listAssets(projectId))[assetId];
  return asset ? rt.store.readProjectFile(projectId, `assets/${asset.preview}`) : null;
}

/** Per-run part shared by the design prompts: brief, approved facts, answer, library and concept. */
export async function runContext(rt: Runtime, s: GraphState, b: BranchState): Promise<{ text: string; images: { png: Buffer; detail: 'low'; caption: string }[] }> {
  const brief = s.brief!;
  const c = b.concept;
  const lib = s.library && s.references !== 'off' ? await libraryPayload({ ...s.library, items: s.library.items.filter((i) => c.borrows.some((x) => x.itemId === i.item.id)) }, libraryReader(rt)) : { text: '', images: [] };
  const text = [
    briefForPrompt(rt, brief, s.input.format === 'carousel'),
    `Approved facts (the only facts you may state):\n${factsForPrompt(s)}`,
    s.answer ? `The user's answer to our question: "${s.answer}"` : '',
    lib.text ? `Library items this concept borrows from:\n${libraryForPrompt(lib.text)}` : '',
    conceptForPrompt(c, b.picture),
  ].filter(Boolean).join('\n\n');
  const picture = b.picture?.assetId ? await assetPreview(rt, s.projectId, b.picture.assetId) : null;
  return { text, images: [...lib.images, ...(picture ? [{ png: picture, detail: 'low' as const, caption: `image ${b.picture!.assetId}` }] : [])] };
}

/** Free HTML or smart-block JSON for one concept; for a carousel, the cover only plus the page plan. Writes concepts/c<n>/design.html. */
export async function designNode(rt: Runtime, s: GraphState, b: BranchState, ctx: NodeCtx = {}): Promise<{ draft: DesignDraft; costs: import('@vb/schema').CostEntry[] }> {
  const theme = conceptTheme(rt.brand, b.concept);
  const carousel = s.input.format === 'carousel';
  const system = designSystemPrompt(rt, 'design', { platform: s.brief?.platform ?? s.input.platform, concept: b.concept, theme, carousel });
  const plan = b.concept.pages;
  const run = await runContext(rt, s, b);
  const ask = carousel
    ? `Design the cover only (one page, role cover) of a ${plan?.length ?? s.brief?.pages ?? 5}-page carousel. The other pages are designed later in the same style, so leave their items off the cover: it carries only the hook.\nPage plan:\n${(plan ?? []).map((p, i) => `${i + 1}. ${p.role}: ${p.message}`).join('\n')}`
    : 'Design this single post (one page, role cover).';
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'design', branch: b.conceptId, promptVersion: system.version, budget: ctx.budget },
    { schema: DesignLlmSchema, schemaName: 'design', system: system.text, user: `${run.text}\n\n${ask}`, images: run.images, check: designProblems },
  );
  const pages = toDraftPages(data.pages.slice(0, 1));
  const approved = new Set(s.facts.filter((f) => f.approved).map((f) => f.id));
  const draft: DesignDraft = {
    conceptId: b.conceptId,
    approach: pages.some((p) => p.block) ? 'block' : 'free',
    tokens: themeTokens(rt.brand, theme),
    theme,
    pages,
    usedFactIds: [...new Set(data.usedFactIds)].filter((id) => approved.has(id)),
    round: 0,
    ...(carousel && plan ? { pagePlan: plan } : {}),
  };
  await rt.store.writeProjectFile(s.projectId, `concepts/${b.conceptId}/design.html`, draftHtml(pages));
  await rt.store.writeProjectFile(s.projectId, `concepts/${b.conceptId}/layout-plan.md`, layoutPlanText(pages));
  return { draft, costs: [cost] };
}
