import { z } from 'zod';
import { ALLOW, isAllowedStyle } from './allowlist.ts';
import type { BrandKit } from './brand.ts';
import { themeTokens } from './brand.ts';
import { DesignFontsSchema } from './fonts.ts';
import { type Hex, isHex } from './color.ts';
import { BRAND_PARTS, type BrandPartKind } from './brandParts.ts';
import { FADES, PATTERN_SLUGS, TEXTURE_SLUGS } from './patterns.ts';
import { BLOCK_NAMES, CANVAS, FILTER_RANGE, FOOTER_NOTE_MAX_CHARS, MAX_NAME, MAX_PAGES, NODE_ROLES, ZOOM_RANGE } from './constants.ts';

export type TokenRef = `$${string}`;
export type Color = Hex | TokenRef;
export type BlockName = (typeof BLOCK_NAMES)[number];
export type NodeRole = (typeof NODE_ROLES)[number];

export const HexSchema = z.custom<Hex>((v) => isHex(v), { message: 'expected a 6-digit hex colour like #FFC94A' });
export const TokenRefSchema = z.custom<TokenRef>(
  (v) => typeof v === 'string' && /^\$[a-z][a-z0-9-]*$/.test(v),
  { message: 'expected a token reference like $accent' },
);
export const ColorSchema = z.custom<Color>(
  (v) => isHex(v) || (typeof v === 'string' && /^\$[a-z][a-z0-9-]*$/.test(v)),
  { message: 'colour must be a 6-digit hex (#RRGGBB) or a $token' },
);

export const RunSchema = z.object({
  text: z.string(),
  mark: z.enum(['primary', 'accent']).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  color: ColorSchema.optional(),
  underline: z.boolean().optional(),
  strike: z.boolean().optional(),
  /** A colour behind the words. `radius` and `spread` run from 0 (square, tight) to 100. */
  highlight: z.object({ color: ColorSchema, radius: z.number().min(0).max(100), spread: z.number().min(0).max(100) }).strict().optional(),
}).strict();
export type Run = z.infer<typeof RunSchema>;

const PointSchema = z.object({ x: z.number(), y: z.number() }).strict();
const Unit = z.number().min(0).max(1);
const FocusSchema = z.object({ x: Unit, y: Unit }).strict();

export const PositionSchema = z.object({
  x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive().optional(), z: z.number().int(),
  home: z.object({ parentId: z.string().min(1), afterId: z.string().min(1).nullable() }).strict(),
}).strict();

// ── Colours, gradients, patterns and pictures that fill a slide or a part ────────────────────────────────────────

const layerShape = {
  /** Its strength; 1 when left out. */
  opacity: Unit.optional(),
  /** Switched off, and kept. */
  off: z.literal(true).optional(),
};
export const GRADIENT_SHAPES = ['line', 'round', 'circle'] as const;
export const GRADIENT_STOPS_MAX = 6;
const GradientSchema = z.object({
  type: z.literal('gradient'), angle: z.number(), from: ColorSchema, to: ColorSchema,
  /** Colours between the two ends; `at` is a share of the way. */
  via: z.array(z.object({ color: ColorSchema, at: Unit }).strict()).max(GRADIENT_STOPS_MAX).optional(),
  /** In a line (when left out), from a point outwards, or around a point. */
  shape: z.enum(GRADIENT_SHAPES).optional(),
  /** The point of the last two. */
  at: FocusSchema.optional(),
  ...layerShape,
}).strict();
export type Gradient = z.infer<typeof GradientSchema>;
export const PATTERN_SCALE = [0.25, 5] as const;
const PatternLayerSchema = z.object({
  type: z.literal('pattern'), pattern: z.enum(PATTERN_SLUGS), color: ColorSchema, ...layerShape, opacity: Unit,
  scale: z.number().min(PATTERN_SCALE[0]).max(PATTERN_SCALE[1]).optional(), angle: z.number().min(-360).max(360).optional(), fade: z.enum(FADES).optional(),
}).strict();
export type PatternLayer = z.infer<typeof PatternLayerSchema>;
export const FillingSchema = z.discriminatedUnion('type', [GradientSchema, PatternLayerSchema]);
export type Filling = z.infer<typeof FillingSchema>;

/**
 * An effect on the letters of a whole text (docs/carousel-frontend-plan.md 5.3b). Sizes are shares of the text size, so they
 * grow with it. `hollow` draws the edge of the letters in the colour of the text and leaves them empty.
 */
export const EFFECT_KINDS = ['shadow', 'outline', 'hollow'] as const;
export const EFFECT_LIMITS = { width: [0.005, 0.2], distance: [0, 0.3], blur: [0, 0.6], strength: [0.05, 1] } as const;
const share = ([lo, hi]: readonly [number, number]) => z.number().min(lo).max(hi);
export const TextEffectSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('shadow'), color: ColorSchema, distance: share(EFFECT_LIMITS.distance), blur: share(EFFECT_LIMITS.blur), strength: share(EFFECT_LIMITS.strength) }).strict(),
  z.object({ kind: z.literal('outline'), color: ColorSchema, width: share(EFFECT_LIMITS.width) }).strict(),
  z.object({ kind: z.literal('hollow'), width: share(EFFECT_LIMITS.width) }).strict(),
]);
export type TextEffect = z.infer<typeof TextEffectSchema>;

const baseShape = {
  id: z.string().min(1),
  name: z.string().min(1).max(MAX_NAME).optional(),
  role: z.enum(NODE_ROLES).optional(),
  locked: z.array(z.string().min(1)).optional(),
  move: PointSchema.optional(),
  position: PositionSchema.optional(),
  /** Turned by hand, in degrees, on top of what its own style says. */
  angle: z.number().min(-360).max(360).optional(),
  /** Not shown and not exported; it keeps its place, so nothing else shifts. */
  hidden: z.literal(true).optional(),
  /** Locked by the user as a whole: neither the canvas nor the agent changes it until it is unlocked. */
  pinned: z.literal(true).optional(),
  /** Parts of a page with the same group are selected, moved and scaled together, wherever they stand in the layout. */
  group: z.string().min(1).max(40).optional(),
  /** Parts on several slides with the same link are one part to the user: the editor changes them together. */
  link: z.string().min(1).max(40).optional(),
  /**
   * What hangs over the left or right edge goes on on the slides beside this one. The part stands on one slide only and the
   * renderer draws the rest, so both halves always fit. For parts directly on the slide. false: the user turned it off.
   */
  over: z.boolean().optional(),
  /** The part of the user's brand this part shows (ownBrand.ts), so that a new name or photo finds it. */
  brand: z.enum(BRAND_PARTS).optional(),
  /** The user put this part on the slide: it stays when an agent draws the slide again. */
  mine: z.literal(true).optional(),
};

type BaseNode = {
  id: string;
  name?: string;
  role?: NodeRole;
  locked?: string[];
  move?: { x: number; y: number };
  position?: z.infer<typeof PositionSchema>;
  angle?: number;
  hidden?: true;
  pinned?: true;
  group?: string;
  link?: string;
  over?: boolean;
  brand?: BrandPartKind;
  mine?: true;
};

export const LIST_KINDS = ['bullet', 'number'] as const;
export type ListKind = (typeof LIST_KINDS)[number];
/** Which edge of a text stays where it is when its words need more or less room. Without one: the top. */
export const ANCHORS = ['top', 'middle', 'bottom'] as const;
export type Anchor = (typeof ANCHORS)[number];

export type ElementNode = BaseNode & {
  type?: 'element';
  tag: string;
  attrs?: Record<string, string>;
  style?: Record<string, string>;
  runs?: Run[];
  /** Every line of the text is an item. */
  list?: ListKind;
  anchor?: Anchor;
  /** A gradient or a pattern over the colour of a box or of a shape in a drawing. */
  filling?: Filling;
  /** On the letters of a text. */
  effect?: TextEffect;
  children?: Node[];
};

export const ImageNodeSchema = z.object({
  ...baseShape,
  type: z.literal('image'),
  asset: z.string().min(1),
  frame: z.object({ w: z.number().positive(), h: z.number().positive(), shape: z.enum(['rect', 'rounded', 'oval', 'arch']) }).strict(),
  focus: FocusSchema,
  zoom: z.number().min(ZOOM_RANGE[0]).max(ZOOM_RANGE[1]),
  flip: z.boolean().optional(),
  filters: z.object({
    brightness: z.number().min(FILTER_RANGE[0]).max(FILTER_RANGE[1]),
    contrast: z.number().min(FILTER_RANGE[0]).max(FILTER_RANGE[1]),
    saturation: z.number().min(FILTER_RANGE[0]).max(FILTER_RANGE[1]),
  }).strict().optional(),
  tint: z.object({ color: ColorSchema, opacity: Unit }).strict().optional(),
  fade: z.object({ to: ColorSchema, start: z.number().min(0).max(100), end: z.number().min(0).max(100) }).strict().optional(),
}).strict();
export type ImageNode = z.infer<typeof ImageNodeSchema>;

export const IconNodeSchema = z.object({
  ...baseShape,
  type: z.literal('icon'),
  icon: z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/, 'icon must look like "set:name"') as unknown as z.ZodType<`${string}:${string}`>,
  size: z.number().positive(),
  color: ColorSchema,
}).strict();
export type IconNode = z.infer<typeof IconNodeSchema>;

export const BlockNodeSchema = z.object({
  ...baseShape,
  type: z.literal('block'),
  block: z.enum(BLOCK_NAMES),
  design: z.string().min(1),
  palette: z.string().min(1).optional(),
  /** Stretched to the height left on its page (the fallback page puts a headline above it). */
  fill: z.literal(true).optional(),
  data: z.unknown(),
}).strict();
export type BlockNode = z.infer<typeof BlockNodeSchema> & { data: unknown };

export const SpacerNodeSchema = z.object({
  ...baseShape,
  type: z.literal('spacer'),
  forId: z.string().min(1),
  w: z.number().min(0),
  h: z.number().min(0),
}).strict();
export type SpacerNode = z.infer<typeof SpacerNodeSchema>;

export type Node = ElementNode | ImageNode | IconNode | BlockNode | SpacerNode;

const SVG_TAGS = new Set<string>(ALLOW.svgTags);
const ALL_TAGS = new Set<string>([...ALLOW.htmlTags, ...ALLOW.svgTags]);
const SVG_ATTRS = new Set<string>([...ALLOW.svgPresentationAttrs, ...ALLOW.svgGeometryAttrs]);

/** `z.lazy` calls its function for every node it parses: without this the schemas would be built anew hundreds of times for one design. */
function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

export const ElementNodeSchema: z.ZodType<ElementNode, z.ZodTypeDef, unknown> = z.lazy(once(() =>
  z.object({
    ...baseShape,
    type: z.literal('element').optional(),
    tag: z.string().refine((t) => ALL_TAGS.has(t), (t) => ({ message: `tag "${t}" is not allowed` })),
    attrs: z.record(z.string()).optional(),
    style: z.record(z.string()).optional(),
    runs: z.array(RunSchema).optional(),
    list: z.enum(LIST_KINDS).optional(),
    anchor: z.enum(ANCHORS).optional(),
    filling: FillingSchema.optional(),
    effect: TextEffectSchema.optional(),
    children: z.array(NodeSchema).optional(),
  }).strict().superRefine((n, ctx) => {
    if (n.runs !== undefined && n.children !== undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['runs'], message: `node ${n.id} has both runs and children` });
    }
    for (const [prop, value] of Object.entries(n.style ?? {})) {
      const r = isAllowedStyle(prop, value);
      if (!r.ok) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['style', prop], message: `style.${prop}: ${r.reason}` });
    }
    for (const [name, value] of Object.entries(n.attrs ?? {})) {
      if (!SVG_TAGS.has(n.tag)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['attrs', name], message: `attrs.${name}: attributes are allowed on SVG tags only` });
      } else if (!SVG_ATTRS.has(name)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['attrs', name], message: `attrs.${name}: attribute is not allowed` });
      } else if (/javascript:|expression\(/i.test(value) || /url\((?!#)/i.test(value)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['attrs', name], message: `attrs.${name}: value is not allowed` });
      }
    }
  }),
));

export const NodeSchema: z.ZodType<Node, z.ZodTypeDef, unknown> = z.lazy(once(() =>
  z.union([ImageNodeSchema, IconNodeSchema, BlockNodeSchema, SpacerNodeSchema, ElementNodeSchema]),
)) as z.ZodType<Node, z.ZodTypeDef, unknown>;

/** What of a slide the user chose by hand, for that slide or for all: an agent leaves it unless the user asks for a change. */
export const PAGE_LOCKS = ['background', 'tokens', 'fonts'] as const;
export type PageLock = (typeof PAGE_LOCKS)[number];

/** What can lie behind a slide, from the bottom up, in any order and number. */
export const BACKGROUND_LAYERS_MAX = 12;
export const BackgroundLayerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('solid'), color: ColorSchema, ...layerShape }).strict(),
  GradientSchema,
  z.object({ type: z.literal('dots'), gap: z.number().positive(), color: ColorSchema, ...layerShape, opacity: Unit }).strict(),
  PatternLayerSchema,
  z.object({ type: z.literal('texture'), texture: z.enum(TEXTURE_SLUGS), color: ColorSchema, ...layerShape, opacity: Unit, scale: z.number().min(PATTERN_SCALE[0]).max(PATTERN_SCALE[1]).optional() }).strict(),
  z.object({ type: z.literal('image'), asset: z.string().min(1), focus: FocusSchema, ...layerShape }).strict(),
  z.object({ type: z.literal('overlay'), color: ColorSchema, ...layerShape, opacity: Unit }).strict(),
]);
export type BackgroundLayer = z.infer<typeof BackgroundLayerSchema>;

export const PageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['cover', 'content', 'closing']).optional(),
  textTone: z.enum(['auto', 'light', 'dark']).optional(),
  /** Call to action or swipe cue on the right of the code-drawn footer. */
  footerNote: z.string().min(1).max(FOOTER_NOTE_MAX_CHARS).optional(),
  background: z.array(BackgroundLayerSchema).max(BACKGROUND_LAYERS_MAX),
  /** Colours and fonts only this slide has; everything else comes from the design. */
  tokens: z.record(HexSchema).optional(),
  fonts: DesignFontsSchema.optional(),
  locked: z.array(z.enum(PAGE_LOCKS)).optional(),
  root: ElementNodeSchema,
}).strict();
export type Page = z.infer<typeof PageSchema>;

/** The colours and fonts a slide is drawn with. */
export const pageTokens = (design: Pick<Design, 'tokens'>, page: Pick<Page, 'tokens'> | undefined): Record<string, Hex> => (page?.tokens ? { ...design.tokens, ...page.tokens } : design.tokens);
export const pageFonts = (design: Pick<Design, 'fonts'>, page: Pick<Page, 'fonts'> | undefined): Design['fonts'] => (page?.fonts ? { ...design.fonts, ...page.fonts } : design.fonts);

export const ClaimSchema = z.object({
  nodeId: z.string().min(1),
  factIds: z.array(z.string().min(1)),
  sentence: z.string(),
  kind: z.enum(['factual', 'opinion']),
  status: z.enum(['supported', 'unsupported', 'unchecked']),
  reason: z.string().optional(),
}).strict();
export type Claim = z.infer<typeof ClaimSchema>;

/** Yields every node in a subtree, depth first, parents before children. */
export function* walkNodes(node: Node): Generator<Node> {
  yield node;
  if (!('type' in node) || node.type === undefined || node.type === 'element') {
    for (const child of (node as ElementNode).children ?? []) yield* walkNodes(child);
  }
}

/** Ids of objects found anywhere inside block data (block items). */
export function blockItemIds(data: unknown): string[] {
  const out: string[] = [];
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      const id = (v as { id?: unknown }).id;
      if (typeof id === 'string') out.push(id);
      for (const value of Object.values(v)) visit(value);
    }
  };
  visit(data);
  return out;
}

/** Every id used in a design: pages, nodes and block items. */
export function allIds(pages: Page[]): string[] {
  const ids: string[] = [];
  for (const page of pages) {
    ids.push(page.id);
    for (const node of walkNodes(page.root)) {
      ids.push(node.id);
      if ('type' in node && node.type === 'block') ids.push(...blockItemIds(node.data));
    }
  }
  return ids;
}

/** Numeric suffix of ids shaped like `n12`, `p3`, `i7`. */
export function idNumber(id: string): number | null {
  const m = /^[a-z](\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

export const DesignSchema = z.object({
  schemaVersion: z.literal(1),
  version: z.number().int().min(0),
  format: z.object({
    kind: z.enum(['single', 'carousel']),
    w: z.literal(CANVAS.w),
    h: z.literal(CANVAS.h),
  }).strict(),
  theme: z.string().min(1),
  tokens: z.record(HexSchema),
  /** The font of each job (fonts.ts); a job left out falls back to the brand's font. */
  fonts: DesignFontsSchema.optional(),
  pages: z.array(PageSchema).min(1, 'a design needs at least 1 page'),
  claims: z.array(ClaimSchema),
  origin: z.object({
    libraryItemId: z.string().min(1), version: z.number().int(), closeness: z.enum(['loose', 'close']),
  }).strict().optional(),
  motion: z.null({ message: 'motion must be null (reserved)' }),
  nextId: z.number().int().min(1),
  lockedTokens: z.array(z.string().min(1)),
}).strict().superRefine((d, ctx) => {
  if (d.format.kind === 'single' && d.pages.length !== 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pages'], message: `a single design has exactly 1 page, found ${d.pages.length}` });
  }
  if (d.format.kind === 'carousel' && d.pages.length > MAX_PAGES) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pages'], message: `a carousel has at most ${MAX_PAGES} pages, found ${d.pages.length}` });
  }
  const seen = new Set<string>();
  let maxNum = 0;
  for (const id of allIds(d.pages)) {
    if (seen.has(id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pages'], message: `duplicate id "${id}"` });
    seen.add(id);
    const n = idNumber(id);
    if (n !== null && n > maxNum) maxNum = n;
  }
  if (d.nextId <= maxNum) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nextId'], message: `nextId ${d.nextId} must be greater than ${maxNum}, the highest id number in use` });
  }
  d.claims.forEach((c, i) => {
    if (!seen.has(c.nodeId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['claims', i, 'nodeId'], message: `claim points at missing node "${c.nodeId}"` });
  });
});
export type Design = z.infer<typeof DesignSchema>;

/** A fresh one-page design in the brand's default theme. */
export function newDesign(brand: BrandKit, format: 'single' | 'carousel'): Design {
  return {
    schemaVersion: 1,
    version: 1,
    format: { kind: format, w: CANVAS.w, h: CANVAS.h },
    theme: brand.defaultTheme,
    tokens: { ...themeTokens(brand, brand.defaultTheme) },
    pages: [{
      id: 'p1',
      background: [{ type: 'solid', color: '$bg' }],
      root: {
        id: 'n1', tag: 'div', name: 'Page',
        style: { padding: '64px', display: 'flex', 'flex-direction': 'column', gap: '32px' },
        children: [],
      },
    }],
    claims: [],
    motion: null,
    nextId: 2,
    lockedTokens: [],
  };
}
