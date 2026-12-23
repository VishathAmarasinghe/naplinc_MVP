import { BLOCK_NAMES, platformOf, type Concept, type Platform } from '@vb/schema';
import type { Runtime } from '../runtime.ts';

const LEFT = /\{\{\s*[\w-]+\s*\}\}/;

/** Throws when an assembled prompt still holds a `{{placeholder}}` (for example one a filled-in skill brought in). */
export function assertFilled(text: string, where: string): string {
  const m = text.match(LEFT);
  if (m) throw new Error(`${where}: placeholder ${m[0]} is still unfilled after assembly`);
  return text;
}

/** The run's platform: the brief's when there is one, else the run input's, else the default. */
export function platformFor(rt: Runtime, slug: string | undefined): Platform & { slug: string } {
  return platformOf(rt.platforms, slug);
}

/** `{{platform}}` and `{{platformNotes}}`. */
export function platformVars(rt: Runtime, slug: string | undefined): { platform: string; platformNotes: string } {
  const p = platformFor(rt, slug);
  return { platform: p.name, platformNotes: `${p.designNotes} Body text is at least ${p.minBody}px here. Aim for at most ${p.maxItemsPerPage} items a page; ${p.strictWords ? `more than ${p.maxWords} words on a page is an error` : `at most ${p.maxWords} words a page`}.` };
}

const ONE_WORD = BLOCK_NAMES.filter((n) => !/[A-Z]/.test(n));
const CAMEL = BLOCK_NAMES.filter((n) => /[A-Z]/.test(n));

/**
 * Whether the design prompt needs the block catalogue: the concept's approach is block, or its visual names a block.
 * Camel-case names count anywhere; one-word names (timeline, tree, ring, compare) only beside the word "block", since
 * "a timeline" is also an archetype drawn as free HTML.
 */
export function conceptUsesBlock(c: Pick<Concept, 'approach' | 'visual' | 'direction'> | null | undefined): boolean {
  if (!c) return false;
  if (c.approach === 'block') return true;
  // v4 concepts describe the visual in their direction (bold move, type, wireframe); v3 ones in `visual`.
  const text = [c.visual, c.direction?.boldMove, c.direction?.type, c.direction?.wireframe].filter(Boolean).join('\n');
  if (CAMEL.some((n) => new RegExp(`\\b${n}\\b`, 'i').test(text))) return true;
  return ONE_WORD.some((n) => new RegExp(`\\b${n}\\s+block\\b|\\bblock\\s+${n}\\b`, 'i').test(text));
}

export const NO_BLOCK_LINE = 'This concept uses no smart block.';
