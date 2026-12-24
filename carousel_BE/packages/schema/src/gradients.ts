import { ALL_PALETTES } from './palettes.ts';
import type { FontPair } from './fontCatalog.ts';
import { FONT_PAIRS } from './fontCatalog.ts';
import type { Gradient } from './design.ts';

/** Ready gradients. Those with names of colours change with the palette. */
export type ReadyGradient = { slug: string; name: string; layer: Gradient };
const g = (slug: string, name: string, layer: Omit<Gradient, 'type'>): ReadyGradient => ({ slug, name, layer: { type: 'gradient', ...layer } });

export const GRADIENTS: ReadyGradient[] = [
  g('deep', 'Deeper below', { angle: 180, from: '$bg', to: '$bg-dark' }),
  g('panel', 'Soft slope', { angle: 145, from: '$bg', to: '$panel' }),
  g('glow-top', 'Glow above', { angle: 0, shape: 'round', at: { x: 0.5, y: 0 }, from: '$accent', to: '$bg', via: [{ color: '$bg', at: 0.55 }] }),
  g('glow-corner', 'Glow in the corner', { angle: 0, shape: 'round', at: { x: 1, y: 0 }, from: '$accent', to: '$bg', via: [{ color: '$bg', at: 0.5 }] }),
  g('glow-low', 'Glow below', { angle: 0, shape: 'round', at: { x: 0.1, y: 1 }, from: '$accent2', to: '$bg', via: [{ color: '$bg', at: 0.5 }] }),
  g('spotlight', 'Light in the middle', { angle: 0, shape: 'round', at: { x: 0.5, y: 0.42 }, from: '$panel', to: '$bg' }),
  g('accent-foot', 'Accent at the foot', { angle: 180, from: '$bg', to: '$accent', via: [{ color: '$bg', at: 0.7 }] }),
  g('sweep', 'Turning light', { angle: 40, shape: 'circle', at: { x: 0.5, y: 0.5 }, from: '$bg', to: '$panel' }),
  g('accents', 'Both accents', { angle: 135, from: '$accent', to: '$accent2' }),
  g('dawn', 'Dawn', { angle: 160, from: '#FFE3C2', to: '#C7D2FF', via: [{ color: '#FFC7D1', at: 0.5 }] }),
  g('dusk', 'Dusk', { angle: 170, from: '#1B1740', to: '#7A2E57', via: [{ color: '#43235F', at: 0.55 }] }),
  g('lagoon', 'Lagoon', { angle: 150, from: '#06373D', to: '#0F6E6A' }),
  g('meadow', 'Meadow', { angle: 160, from: '#F3FBDD', to: '#BFE8CF' }),
  g('ember', 'Ember', { angle: 145, from: '#5C1322', to: '#A8391B' }),
  g('mist', 'Mist', { angle: 180, from: '#FBFCFE', to: '#DCE4EE' }),
];

/** Colours, fonts and a background that go together, by chance. `roll` gives a number from 0 to 1. */
export type Surprise = { palette: (typeof ALL_PALETTES)[number]; fonts: FontPair; gradient: Gradient | null; pattern: { slug: 'grid' | 'dots' | 'diagonal' | 'waves' | 'plus' | 'graph' | 'confetti' | 'contours'; color: '$ink' | '$accent'; fade: 'top-left' | 'top-right' | 'bottom-left' | 'middle' } | null };
export function surprise(roll: () => number, not?: { palette?: string | undefined }): Surprise {
  const one = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(roll() * list.length))]!;
  const kind = roll();
  const ground = one(['deep', 'panel', 'spotlight', 'sweep']);
  return {
    palette: one(ALL_PALETTES.filter((p) => p.slug !== not?.palette)),
    fonts: one(FONT_PAIRS.filter((p) => p.featured)),
    // Only grounds that stay near the background colour: the words on them must be easy to read.
    gradient: kind > 0.45 ? GRADIENTS.find((x) => x.slug === ground)!.layer : null,
    pattern: kind < 0.75 ? { slug: one(['grid', 'dots', 'diagonal', 'waves', 'plus', 'graph', 'confetti', 'contours'] as const), color: one(['$ink', '$accent'] as const), fade: one(['top-left', 'top-right', 'bottom-left', 'middle'] as const) } : null,
  };
}
