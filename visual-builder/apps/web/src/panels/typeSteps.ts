import type { BrandKit, NodeRole } from '@vb/schema';

/** Roles whose text must stay at or above the brand's minimum body size. */
const BODY_ROLES = new Set<string>(['body', 'caption', 'label', 'source', 'subtitle']);

/** The next type-scale step strictly above or below `currentPx`; null past either end or below the minimum for body roles. */
export function nextSize(currentPx: number, scale: BrandKit['typeScale'], dir: 'up' | 'down', role: NodeRole | undefined, minBody: number): number | null {
  const steps = [...new Set(Object.values(scale))].sort((a, b) => a - b);
  if (dir === 'up') return steps.find((s) => s > currentPx) ?? null;
  const floor = role && BODY_ROLES.has(role) ? minBody : -Infinity;
  const below = steps.filter((s) => s < currentPx && s >= floor);
  return below.length ? below[below.length - 1]! : null;
}

/** A `font-size` style value in px, or the computed size when it is unset or not in px. */
export function styleSizePx(value: string | undefined, computedPx: number): number {
  const m = value ? /^(\d+(?:\.\d+)?)px$/.exec(value.trim()) : null;
  return m ? Number(m[1]) : computedPx;
}
