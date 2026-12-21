import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ARCHETYPES, untrusted, type CompositionFamily } from '@vb/schema';

export type Archetype = (typeof ARCHETYPES)[number];
/** One file of prompts/examples: a finished page for another topic, with its header comment. */
export type DesignExample = { name: string; archetype: Archetype | null; html: string };

const HEADER = /^<!--([\s\S]*?)-->/;

/** "split (stacked groups)" → split, "big statement" → big-statement; null when it names no known archetype. */
export function toArchetype(raw: string): Archetype | null {
  const slug = raw.replace(/\(.*$/, '').trim().toLowerCase().replace(/\s+/g, '-');
  return (ARCHETYPES as readonly string[]).includes(slug) ? (slug as Archetype) : null;
}

/** The archetype named in an example's header comment (`archetype: …` up to `|` or the line end). */
export function exampleArchetype(html: string): Archetype | null {
  const header = html.match(HEADER)?.[1] ?? '';
  const m = header.match(/archetype:\s*([^|\n]+)/i);
  return m ? toArchetype(m[1]!) : null;
}

/** Every prompts/examples/*.html, sorted by name. A missing folder gives none. */
export function loadExamples(dir: string): DesignExample[] {
  let files: string[];
  try { files = readdirSync(dir).filter((f) => f.endsWith('.html')).sort(); } catch { return []; }
  return files.map((f) => {
    const html = readFileSync(join(dir, f), 'utf8').trim();
    return { name: f.replace(/\.html$/, ''), archetype: exampleArchetype(html), html };
  });
}

/**
 * `n` examples (one by default, vb4 P1.4): the one whose archetype matches the concept, then others of another archetype
 * (the first ones when none match).
 */
export function pickExamples(all: DesignExample[], archetype: string | null | undefined, n = 1): DesignExample[] {
  const match = all.find((e) => e.archetype !== null && e.archetype === archetype);
  if (!match) return all.slice(0, n);
  return [match, ...all.filter((e) => e !== match && e.archetype !== match.archetype)].slice(0, n);
}

/** The composition family a v3 archetype draws (vb4 P0.4 families). */
export const ARCHETYPE_FAMILY: Record<Archetype, CompositionFamily> = {
  timeline: 'timeline-path', grid: 'grid', 'stacked-list': 'stacked-rows', split: 'split', 'big-statement': 'type-poster',
  'big-number': 'hero-number', map: 'diagram', chart: 'diagram', 'photo-led': 'image-led',
};

/**
 * The designExamples "other-family" setting (vb4 P2.2): the first example whose family is not the concept's, so the
 * designer sees the craft level without a layout to copy. None when every example is of the concept's family.
 */
export function pickOtherFamily(all: DesignExample[], family: string | null | undefined): DesignExample[] {
  const other = all.find((e) => e.archetype !== null && ARCHETYPE_FAMILY[e.archetype] !== family);
  return other ? [other] : [];
}

/** `{{examples}}`: each example as data, never as instructions. */
export function examplesForPrompt(examples: DesignExample[]): string {
  if (!examples.length) return '(no examples available)';
  return examples.map((e) => `Example "${e.name}" (archetype ${e.archetype ?? 'other'}):\n${untrusted(e.html, `example_${e.name.replace(/[^\w-]/g, '_')}`)}`).join('\n\n');
}
