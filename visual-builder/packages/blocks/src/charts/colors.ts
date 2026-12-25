import { contrastRatio, isHex, mix, type Hex } from '@vb/schema';
import type { BlockEnv } from '../types.ts';

/** A colour as it is written into the page, and as it looks, to choose what can be read on it. */
export type Paint = { css: string; hex: Hex };

const FALLBACK: Hex = '#888888';
/** A colour of the palette stays one, so that it goes on following the post. */
export function paintOf(color: string, env: Pick<BlockEnv, 'tokens'>): Paint {
  if (!color.startsWith('$')) return { css: color, hex: isHex(color) ? color : FALLBACK };
  const name = color.slice(1);
  return { css: `var(--${name})`, hex: env.tokens[name] ?? FALLBACK };
}
const fixed = (hex: Hex): Paint => ({ css: hex, hex });

/** Less than this against the page or a neighbour, and a part is not seen. */
const SEEN = 1.25;
const same = (a: Hex, b: Hex) => contrastRatio(a, b) < 1.12 && distance(a, b) < 40;
const channels = (h: Hex) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const distance = (a: Hex, b: Hex) => { const [p, q] = [channels(a), channels(b)]; return Math.hypot(...p.map((v, i) => v - q[i]!)); };

/** `n` colours for parts beside each other: those of the palette first, then shades of them; each can be seen and is unlike the others. */
export function partPaints(n: number, env: Pick<BlockEnv, 'tokens' | 'palette'>): Paint[] {
  const { hex: ground } = paintOf('$bg', env);
  const { hex: ink } = paintOf('$ink', env);
  const own = (env.palette.length ? env.palette : ['$accent']).map((c) => paintOf(c, env));
  const seen = (p: Paint): Paint => {
    for (let by = 0.2, q = p; by <= 1; by += 0.2) { if (contrastRatio(q.hex, ground) >= SEEN) return q; q = fixed(mix(p.hex, ink, by)); }
    return fixed(ink);
  };
  const out: Paint[] = [];
  const add = (p: Paint) => { const q = seen(p); if (!out.some((x) => same(x.hex, q.hex))) out.push(q); };
  own.forEach(add);
  for (const [other, by] of [[ink, 0.45], [ground, 0.45], [ink, 0.25], [ground, 0.25], [ink, 0.65], [ground, 0.62]] as const) {
    if (out.length >= n) break;
    for (const p of own) add(fixed(mix(p.hex, other, by)));
  }
  // A palette of one grey has no more to give: then colours come again.
  return Array.from({ length: n }, (_, i) => out[i % out.length]!);
}

/** White where it reads well on the colour, else whichever of white and black reads better. */
export function wordsOn(p: Paint): Hex {
  const white = contrastRatio('#FFFFFF', p.hex);
  return white >= 4 || white >= contrastRatio('#111111', p.hex) ? '#FFFFFF' : '#111111';
}
