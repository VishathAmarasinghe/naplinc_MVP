import { platformOf, type Platform } from '@vb/schema';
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
