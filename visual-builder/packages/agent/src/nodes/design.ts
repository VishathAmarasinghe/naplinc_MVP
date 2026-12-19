import { getBlock, validateBlockData } from '@vb/blocks';
import { libraryPayload } from '@vb/library';
import {
  allowlistForPrompt, BackgroundLayerSchema, BLOCK_NAMES, BlockNodeSchema, DesignLlmSchema, themeTokens,
  type BackgroundLayer, type BackgroundLayerLlm, type BlockName, type BlockNode, type BrandKit, type DesignDraft, type DesignLlm,
} from '@vb/schema';
import type { BranchState, GraphState, NodeCtx } from '../graph/types.ts';
import type { Runtime } from '../runtime.ts';
import { factsForPrompt, libraryReader } from './concepts.ts';

export const PAGE_SEPARATOR = '\n<!-- page -->\n';

/** The brand section of the design prompt: tokens, fonts, document defaults, type scale and voice. */
export function brandForPrompt(brand: BrandKit): string {
  const tokens = themeTokens(brand, brand.defaultTheme);
  const body = brand.fonts.body;
  const heading = brand.fonts.heading;
  return [
    `Brand: ${brand.name}. Voice: ${brand.voice}`,
    `Colour tokens (theme "${brand.defaultTheme}"; use as var(--name)): ${Object.entries(tokens).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    `Fonts: headings "${heading.family}" (weights ${heading.weights.join(', ')}), body "${body.family}" (weights ${body.weights.join(', ')}).`,
    `Document defaults: body text ${brand.typeScale.body}px "${body.family}" with line-height ${brand.lineHeight.body}; h1, h2, h3 use "${heading.family}" with line-height ${brand.lineHeight.heading}; text colour var(--ink).`,
    `Type scale (px): ${Object.entries(brand.typeScale).map(([k, v]) => `${k} ${v}`).join(', ')}. Minimum body size ${brand.minBody}px.`,
    `Spacing unit ${brand.spacing.unit}px; margin ${brand.spacing.margin}px. Corner radius: small ${brand.radius.small}px, medium ${brand.radius.medium}px, large ${brand.radius.large}px.`,
  ].join('\n');
}

/** Fixed part of the design prompts, identical for every run so the provider can cache it. */
export function designSystemPrompt(rt: Runtime, node: 'design' | 'design_page' | 'restyle' = 'design'): { version: string; text: string } {
  const rules = rt.prompts.load('design');
  const extra = node === 'design' ? null : rt.prompts.load(node);
  const text = [
    rules.text.trim(),
    allowlistForPrompt(),
    `## Smart blocks\n${blocksForPrompt()}`,
    `## Brand kit\n${brandForPrompt(rt.brand)}`,
    ...(extra ? [extra.text.trim()] : []),
  ].join('\n\n');
  return { version: extra ? `${rules.version}+${node}@${extra.version}` : rules.version, text };
}

type BlockJson = { block: BlockName; design: string; palette?: string; data: unknown };

/** One paragraph per block plus example data in the exact JSON shape the block validates. */
export function blocksForPrompt(): string {
  return BLOCK_NAMES.map((name) => {
    const def = getBlock(name);
    return `- ${name} (designs: ${def.designs.join(', ')}): ${def.description}\n  Example: ${JSON.stringify({ block: name, design: def.designs[0], data: def.sample })}`;
  }).join('\n');
}

/** List items the model left without an id get i1, i2 … (ids are bookkeeping, not design). Invalid JSON is returned as is. */
export function normaliseBlockJson(json: string): string {
  let o: Partial<BlockJson> | null;
  try { o = JSON.parse(json) as Partial<BlockJson>; } catch { return json; }
  if (!o || typeof o !== 'object' || !(BLOCK_NAMES as readonly string[]).includes(String(o.block)) || !o.data || typeof o.data !== 'object') return json;
  const lists = Object.keys(getBlock(o.block as BlockName).lists);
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

export function toBackground(layers: BackgroundLayerLlm[]): BackgroundLayer[] {
  const out: BackgroundLayer[] = [];
  for (const l of layers) {
    const candidate = l.type === 'solid' ? { type: 'solid', color: colour(l.color) }
      : l.type === 'gradient' ? { type: 'gradient', angle: l.angle ?? 180, from: colour(l.from), to: colour(l.to) }
        : l.type === 'dots' ? { type: 'dots', gap: l.gap, color: colour(l.color), opacity: l.opacity }
          : { type: 'overlay', color: colour(l.color), opacity: l.opacity };
    const r = BackgroundLayerSchema.safeParse(candidate);
    if (r.success) out.push(r.data);
  }
  return out;
}

export function toBlockNode(json: string): BlockNode {
  const o = JSON.parse(normaliseBlockJson(json)) as BlockJson;
  return BlockNodeSchema.parse({ id: 'block', type: 'block', block: o.block, design: o.design, ...(o.palette ? { palette: o.palette } : {}), data: o.data }) as BlockNode;
}

/** DesignLlm pages → DesignDraft pages with ids p1… (blockJson parsed into a block node). */
export function toDraftPages(pages: DesignLlm['pages'], firstPage = 1): DesignDraft['pages'] {
  return pages.map(cleanPage).map((p, i) => ({
    id: `p${firstPage + i}`,
    ...(p.blockJson ? { block: toBlockNode(p.blockJson) } : { html: p.html ?? '' }),
    background: toBackground(p.background),
  }));
}

export function draftHtml(pages: DesignDraft['pages']): string {
  return pages.map((p) => p.html ?? `<div data-block='${JSON.stringify(p.block ? { block: p.block.block, design: p.block.design, data: p.block.data } : {}).replace(/'/g, '&#39;')}'></div>`).join(PAGE_SEPARATOR);
}

/** Per-run part shared by the design prompts: brief, approved facts, answer, library and concept. */
export async function runContext(rt: Runtime, s: GraphState, b: BranchState): Promise<{ text: string; images: { png: Buffer; detail: 'low'; caption: string }[] }> {
  const brief = s.brief!;
  const c = b.concept;
  const lib = s.library && s.references !== 'off' ? await libraryPayload({ ...s.library, items: s.library.items.filter((i) => c.borrows.some((x) => x.itemId === i.item.id)) }, libraryReader(rt)) : { text: '', images: [] };
  const text = [
    `Brief: audience ${brief.audience}. Core message: "${brief.coreMessage}". Angle: ${brief.angle}. Tone: ${brief.tone}.`,
    brief.mustInclude.length ? `Must include: ${brief.mustInclude.map((m) => `"${m}"`).join('; ')}.` : '',
    `Approved facts (the only facts you may state):\n${factsForPrompt(s)}`,
    s.answer ? `The user's answer to our question: "${s.answer}"` : '',
    lib.text ? `Library items this concept borrows from:\n${lib.text}` : '',
    `Concept ${c.id} (${c.strategy}, approach ${c.approach}${c.block ? `, block ${c.block}` : ''}): ${c.idea}\nVisual: ${c.visual}`,
    c.borrows.length ? `Borrows: ${c.borrows.map((x) => `${x.itemId}: ${x.what}`).join('; ')}. New idea: ${c.newIdea}` : (c.newIdea ? `New idea: ${c.newIdea}` : ''),
  ].filter(Boolean).join('\n\n');
  return { text, images: lib.images };
}

/** Free HTML or smart-block JSON for one concept; for a carousel, the cover only plus the page plan. Writes concepts/c<n>/design.html. */
export async function designNode(rt: Runtime, s: GraphState, b: BranchState, ctx: NodeCtx = {}): Promise<{ draft: DesignDraft; costs: import('@vb/schema').CostEntry[] }> {
  const system = designSystemPrompt(rt);
  const carousel = s.input.format === 'carousel';
  const plan = b.concept.pages;
  const run = await runContext(rt, s, b);
  const ask = carousel
    ? `Design the cover only (one page, role cover) of a ${plan?.length ?? s.brief?.pages ?? 5}-page carousel. The other pages are designed later in the same style.\nPage plan:\n${(plan ?? []).map((p, i) => `${i + 1}. ${p.role}: ${p.message}`).join('\n')}`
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
    tokens: themeTokens(rt.brand, rt.brand.defaultTheme),
    pages,
    usedFactIds: [...new Set(data.usedFactIds)].filter((id) => approved.has(id)),
    round: 0,
    ...(carousel && plan ? { pagePlan: plan } : {}),
  };
  await rt.store.writeProjectFile(s.projectId, `concepts/${b.conceptId}/design.html`, draftHtml(pages));
  return { draft, costs: [cost] };
}
