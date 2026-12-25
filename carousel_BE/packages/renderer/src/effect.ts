import type { TextEffect } from '@vb/schema';

const em = (share: number) => `${Number(share.toFixed(4))}em`;

/** An effect on the letters as CSS. The edge of an outline lies behind the letters, so they keep their shape. */
export function effectStyle(e: TextEffect): Record<string, string> {
  if (e.kind === 'shadow') return { 'text-shadow': `${em(e.distance)} ${em(e.distance)} ${em(e.blur)} color-mix(in srgb, ${e.color} ${Math.round(e.strength * 100)}%, transparent)` };
  // Half of the line lies inside the letter, where an outline is covered.
  if (e.kind === 'outline') return { '-webkit-text-stroke': `${em(e.width * 2)} ${e.color}`, 'paint-order': 'stroke fill' };
  return { '-webkit-text-stroke': `${em(e.width)} currentcolor`, '-webkit-text-fill-color': 'transparent' };
}
