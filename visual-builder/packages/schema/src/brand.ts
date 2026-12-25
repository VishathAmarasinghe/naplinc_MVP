import { z } from 'zod';
import { contrastRatio, type Hex, isHex, mix, relativeLuminance } from './color.ts';
import { MIN_CONTRAST } from './constants.ts';

/** The jumbo type step when the kit does not set one. */
export const JUMBO_DEFAULT = 200;

/** The look of generated images when the kit does not set one (vb4 P3.3). */
export const IMAGE_STYLE_DEFAULT = 'Clean editorial illustration with simple shapes and few colours';

export class BrandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BrandError';
  }
}

const Hex6 = z.custom<Hex>((v) => isHex(v), { message: 'expected a 6-digit hex colour' });
const FontSchema = z.object({ family: z.string().min(1), weights: z.array(z.number().int()).min(1), files: z.string().min(1) }).strict();

export const BrandKitSchema = z.object({
  name: z.string().min(1),
  handle: z.string(),
  defaultTheme: z.string().min(1),
  themes: z.record(z.record(Hex6)),
  fonts: z.object({ heading: FontSchema, body: FontSchema, mono: FontSchema }).strict(),
  typeScale: z.object({
    caption: z.number(), body: z.number(), lead: z.number(), h3: z.number(),
    h2: z.number(), h1: z.number(), display: z.number(), hero: z.number(),
    /** One number or a statement of up to 4 words per page (vb4 P1.7). */
    jumbo: z.number().default(JUMBO_DEFAULT),
  }).strict(),
  minBody: z.number().positive(),
  lineHeight: z.object({ heading: z.number().positive(), body: z.number().positive() }).strict(),
  spacing: z.object({ unit: z.number().positive(), margin: z.number().min(0) }).strict(),
  radius: z.object({ small: z.number(), medium: z.number(), large: z.number() }).strict(),
  footer: z.object({ showBrand: z.boolean(), showSource: z.boolean() }).strict(),
  iconSet: z.string().min(1),
  voice: z.string(),
  /** The look every generated image shares: medium, light, level of detail (vb4 P3.3). */
  imageStyle: z.string().min(1).default(IMAGE_STYLE_DEFAULT),
  /** The logo as a PNG, JPG or WebP file of the workspace, e.g. "logo.png". A run can bring its own. */
  logo: z.string().regex(/^[\w-]+(\/[\w-]+)*\.(png|jpe?g|webp)$/i, 'a picture file of the workspace').optional(),
}).strict();
export type BrandKit = z.infer<typeof BrandKitSchema>;

const REQUIRED_TOKENS = ['bg', 'panel', 'ink', 'ink-muted', 'accent', 'on-accent'];
const CONTRAST_PAIRS: [string, string][] = [['ink', 'bg'], ['ink-muted', 'bg'], ['on-accent', 'accent'], ['ink', 'panel']];

/** Base tokens are names without a hyphen (bg, ink, accent, accent2, panel). */
const isBaseToken = (name: string) => !name.includes('-');

function deriveVariants(tokens: Record<string, Hex>): Record<string, Hex> {
  const out = { ...tokens };
  for (const [name, value] of Object.entries(tokens)) {
    if (!isBaseToken(name)) continue;
    out[`${name}-dark`] ??= mix(value, '#000000', 0.25);
    out[`${name}-light`] ??= mix(value, '#FFFFFF', 0.6);
  }
  return out;
}

/** Parse a brand kit, derive missing -dark/-light variants and validate contrast. Throws BrandError. */
export function loadBrand(json: unknown): BrandKit {
  const parsed = BrandKitSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0]!;
    throw new BrandError(`brand.json is invalid: ${first.path.join('.') || '(root)'}: ${first.message}`);
  }
  const brand = parsed.data;
  const names = Object.keys(brand.themes);
  if (names.length === 0) throw new BrandError('brand.json has no themes');
  if (!brand.themes[brand.defaultTheme]) throw new BrandError(`defaultTheme "${brand.defaultTheme}" is not one of: ${names.join(', ')}`);

  const themes: Record<string, Record<string, Hex>> = {};
  for (const name of names) themes[name] = deriveVariants(brand.themes[name]!);

  const all = new Set(names.flatMap((n) => Object.keys(themes[n]!)));
  for (const name of names) {
    for (const token of all) {
      if (!(token in themes[name]!)) throw new BrandError(`${name}: missing token "${token}" (token names must be the same in every theme)`);
    }
    for (const token of REQUIRED_TOKENS) {
      if (!(token in themes[name]!)) throw new BrandError(`${name}: missing required token "${token}"`);
    }
    for (const [fg, bg] of CONTRAST_PAIRS) {
      const ratio = contrastRatio(themes[name]![fg]!, themes[name]![bg]!);
      if (ratio < MIN_CONTRAST) {
        throw new BrandError(`${name}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${MIN_CONTRAST}:1`);
      }
    }
  }
  return { ...brand, themes };
}

/** The kit's name and handle are still the template's ("Your brand", "@yourname"): no scored or published run should show them. */
export function isPlaceholderBrand(brand: Pick<BrandKit, 'name' | 'handle'>): boolean {
  return brand.name.trim().toLowerCase() === 'your brand' || brand.handle.trim().toLowerCase() === '@yourname';
}

export function themeTokens(brand: BrandKit, theme: string): Record<string, Hex> {
  const tokens = brand.themes[theme];
  if (!tokens) throw new BrandError(`unknown theme "${theme}"`);
  return { ...tokens };
}

type Tone = { ink: Hex; 'ink-muted': Hex };

/** Text colours for dark and light backgrounds, taken from the brand's dark and light themes. */
export function textTones(brand: BrandKit): { onDark: Tone; onLight: Tone } {
  const entries = Object.values(brand.themes);
  const dark = entries.find((t) => relativeLuminance(t['bg']!) < 0.5);
  const light = entries.find((t) => relativeLuminance(t['bg']!) >= 0.5);
  if (!dark || !light) {
    return {
      onDark: { ink: '#FFFFFF', 'ink-muted': '#E6E6EE' },
      onLight: { ink: '#111111', 'ink-muted': '#444444' },
    };
  }
  return {
    onDark: { ink: dark['ink']!, 'ink-muted': dark['ink-muted']! },
    onLight: { ink: light['ink']!, 'ink-muted': light['ink-muted']! },
  };
}
