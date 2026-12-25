import { processUpload } from '@vb/assets';
import { brandParts, isWords, knownWords, signedAs } from '@vb/ops';
import { firstBrand, fontLock, LookChoicesSchema, paletteProblem, paletteTokens, signature, TEMPLATE_AUTHOR, walkNodes, type Concept, type Design, type ElementNode, type LookChoices, type Node, type OwnBrand } from '@vb/schema';
import { brandKit } from '@vb/store';
import { z } from 'zod';
import type { Runtime } from './runtime.ts';

/**
 * The user's own choices about a carousel (docs/carousel-plan.md 3.3): their name, handle and logo take the place of the
 * brand's for this carousel alone, also in later edits. And the looks of the last carousels, so the next one differs.
 */
export const LOOK_FILE = 'source/look.json';

/** The runtime as one carousel sees it: the same, with that carousel's name, handle, logo and photo. */
export function runtimeWith(rt: Runtime, look: LookChoices | undefined): Runtime {
  if (!look || (look.name === undefined && look.handle === undefined && !look.logo && !look.photo)) return rt;
  return { ...rt, brand: { ...rt.brand, name: look.name ?? rt.brand.name, handle: look.handle ?? (look.name === undefined ? rt.brand.handle : '') }, ...(look.logo ? { logo: look.logo } : {}), ...(look.photo ? { photo: look.photo } : {}) };
}

/** The choices a carousel was made with. */
export async function madeLook(store: Runtime['store'], projectId: string): Promise<LookChoices | undefined> {
  const buf = await store.readProjectFile(projectId, LOOK_FILE);
  if (!buf) return undefined;
  try { return LookChoicesSchema.safeParse(JSON.parse(buf.toString('utf8'))).data; } catch { return undefined; }
}

/**
 * What the user chose before the carousel was made counts like what they picked in the panels: the chat leaves it alone
 * until they ask for something else (docs/carousel-frontend-plan.md 5.10 C).
 */
export function lockChoices(design: Design, look: LookChoices | undefined, own: Pick<OwnBrand, 'words' | 'former'>): Design {
  if (!look) return design;
  const d = structuredClone(design);
  d.lockedTokens = [...new Set([
    ...d.lockedTokens, ...(look.colors ? Object.keys(paletteTokens(look.colors)).filter((n) => n in d.tokens) : []),
    ...(['heading', 'body'] as const).flatMap((r) => (look.fonts?.[r] ? [fontLock(r)] : [])),
  ])];
  if (look.background) for (const p of d.pages) p.locked = [...new Set([...(p.locked ?? []), 'background' as const])];
  const lock = (n: Node, field: string) => { n.locked = [...new Set([...(n.locked ?? []), field])]; };
  if (look.name) for (const { node, kind } of brandParts(d, knownWords(own, [{ name: look.name, handle: look.handle ?? '' }]))) if (isWords(kind) && (node as ElementNode).runs) lock(node, 'runs');
  const pictures = new Set([look.logo && look.logo.asset, look.photo && look.photo.asset].filter(Boolean));
  for (const p of d.pages) for (const n of walkNodes(p.root)) if (n.type === 'image' && pictures.has(n.asset)) lock(n, 'asset');
  return d;
}

/** The name a carousel was drawn with: by it the name lines are found that nobody marked yet. */
export async function signedName(rt: Pick<Runtime, 'store' | 'brand'>, projectId: string): Promise<{ name: string; handle: string }> {
  const look = await madeLook(rt.store, projectId);
  return { name: look?.name ?? rt.brand.name, handle: look?.handle ?? (look?.name === undefined ? rt.brand.handle : '') };
}

/** The same as they are now: a name that was changed on the slides holds for everything drawn later. */
export async function savedLook(rt: Runtime, projectId: string): Promise<LookChoices | undefined> {
  const [look, design] = await Promise.all([madeLook(rt.store, projectId), rt.store.loadDesign(projectId).catch(() => null)]);
  const now = design && signedAs(design);
  return now ? { ...look, ...now } : look;
}

/** The same for a saved carousel. */
export const projectRuntime = async (rt: Runtime, projectId: string): Promise<Runtime> => runtimeWith(rt, await savedLook(rt, projectId));

/** What a short request says about templates by itself: "no templates", "only templates", or the name of one. */
export async function saidOnTemplates(rt: Runtime, text: string): Promise<Pick<LookChoices, 'templates' | 'template'>> {
  const t = text.toLowerCase();
  if (/\b(?:no|without(?: any)?|don't use(?: any)?|do not use(?: any)?) templates?\b/.test(t)) return { templates: 'none' };
  const names = await rt.templates?.list().catch(() => []) ?? [];
  const named = names.find((x) => t.includes(x.slug) || new RegExp(`\\b${x.name.toLowerCase().replace(/[^a-z0-9]+/g, '\\W+')}\\b`).test(t) && /\btemplate\b/.test(t));
  const only = /\b(?:only|just)(?: use| with| from)?(?: the| your)? templates?\b|\btemplates? only\b/.test(t);
  return { ...(only ? { templates: 'only' as const } : {}), ...(named ? { template: named.slug } : {}) };
}

/** What the user did not say for this carousel comes from their own brand: name and handle, colours, fonts, and the logo of a company. */
async function withOwnBrand(rt: Runtime, projectId: string, look: LookChoices | undefined): Promise<LookChoices | undefined> {
  const kit = brandKit(rt.store, firstBrand(rt.brand));
  const own = await kit.read();
  if (!own.revision) return look;
  const by = signature(own);
  const mine = look?.name === undefined && look?.handle === undefined && !!by.name;
  const logo = mine && !look?.logo && (!own.words.name || !own.words.company) ? await kit.assetIn(projectId, 'logo') : null;
  // The photo belongs to a person: a carousel signed by somebody else, or by a company, goes without it.
  const photo = mine && own.words.name && look?.photo === undefined ? await kit.assetIn(projectId, 'photo') : null;
  return {
    ...(own.colors && !paletteProblem(own.colors) ? { colors: own.colors } : {}), ...(own.fonts ? { fonts: own.fonts } : {}),
    ...look,
    ...(mine ? by : {}), ...(logo ? { logo: { asset: logo.id, width: logo.width, height: logo.height } } : {}), ...(photo ? { photo: { asset: photo.id, width: photo.width, height: photo.height } } : {}),
  };
}

/** The choices as the run works with them: without a logo of their own, the one of the brand becomes an asset of the project. */
export async function settleLook(rt: Runtime, projectId: string, said: LookChoices | undefined): Promise<LookChoices | undefined> {
  // A brand that cannot be read must not stop a carousel.
  const look = await withOwnBrand(rt, projectId, said).catch((e: unknown) => { console.warn('[brand]', e instanceof Error ? e.message : e); return said; });
  let next = look;
  if (!look?.logo && look?.name === undefined && rt.brand.logo) {
    const file = await rt.store.readWorkspaceFile(rt.brand.logo);
    // A logo that cannot be read must not stop a carousel.
    const up = file ? await processUpload(file).catch(() => null) : null;
    if (up) {
      const a = await rt.store.saveAsset(projectId, { original: up.original, preview: up.preview, ext: up.ext }, { mime: up.mime, width: up.width, height: up.height, brightness: up.brightness, alt: `${rt.brand.name} logo` });
      next = { ...look, logo: { asset: a.id, width: a.width, height: a.height } };
    } else console.warn(`[brand] the logo ${rt.brand.logo} cannot be read`);
  }
  if (next) await rt.store.writeProjectFile(projectId, LOOK_FILE, JSON.stringify(next, null, 2));
  return next;
}

/** Why a text may not stand in this carousel: it names the brand the templates are written for, and this is another one's. */
export function foreignName(rt: Pick<Runtime, 'brand'>, text: string, approved: string): string | null {
  const own = `${rt.brand.name} ${rt.brand.handle} ${approved}`.toLowerCase();
  const { name } = TEMPLATE_AUTHOR;
  return text.toLowerCase().includes(name.toLowerCase()) && !own.includes(name.toLowerCase()) ? `"${text}" is the name in the template's sample, not the user's: use "${rt.brand.name}"${rt.brand.handle ? ` or "${rt.brand.handle}"` : ''}.` : null;
}

// ── Recent looks ─────────────────────────────────────────────────────────────────────────────────────────────────

const RECENT_FILE = 'recent-looks.json';
const RECENT_KEPT = 20;
/** A template that led one of the last few carousels leads no new one, unless the user names it. */
export const RECENT_TEMPLATES = 3;
const RECENT_SHOWN = 4;

const RecentSchema = z.array(z.object({ projectId: z.string(), at: z.string(), leader: z.string().nullable(), titleFont: z.string(), colors: z.array(z.string()), idea: z.string() }).strict());
export type RecentLook = z.infer<typeof RecentSchema>[number];

/** The looks of the last carousels, the newest first. One list for this workspace: today it has one user. */
export async function recentLooks(rt: Runtime): Promise<RecentLook[]> {
  const buf = await rt.store.readWorkspaceFile(RECENT_FILE);
  if (!buf) return [];
  try { return RecentSchema.parse(JSON.parse(buf.toString('utf8'))); } catch { return []; }
}

export async function rememberLook(rt: Runtime, projectId: string, c: Concept): Promise<void> {
  if (!c.style) return;
  const { style } = c;
  const now: RecentLook = { projectId, at: new Date().toISOString(), leader: style.origin?.leader ?? null, titleFont: style.fonts.heading.family, colors: [style.tokens.bg!, style.tokens.accent!], idea: c.idea };
  const others = (await recentLooks(rt)).filter((x) => x.projectId !== projectId);
  await rt.store.writeWorkspaceFile(RECENT_FILE, JSON.stringify([now, ...others].slice(0, RECENT_KEPT), null, 2));
}

export const recentText = (looks: RecentLook[]): string => looks.slice(0, RECENT_SHOWN).map((l) => `- ${l.idea} (${l.leader ? `template ${l.leader}, ` : ''}titles in ${l.titleFont}, ${l.colors.join(' and ')})`).join('\n');
