import type { BrandKit } from '@vb/schema';
import type { Runtime } from '../runtime.ts';
import type { Skill } from './loader.ts';

/** The brand values skills and prompts are filled with. */
/** What the jumbo type step is for, wherever the type scale is shown to a model (vb4 P1.7). */
export const JUMBO_USE = 'one number or a statement of up to 4 words per page';

export function brandVars(brand: BrandKit): Record<string, string> {
  return {
    typeScale: Object.entries(brand.typeScale).map(([k, v]) => `${k} ${v}px${k === 'jumbo' ? ` (${JUMBO_USE})` : ''}`).join(', '),
    minBody: String(brand.minBody),
    margin: String(brand.spacing.margin),
    spacingUnit: String(brand.spacing.unit),
    voice: brand.voice,
  };
}

/** The skill's "## Avoid" section: from its heading up to the next heading of the same level (or the end). */
const AVOID = /^## Avoid[^\n]*\n[\s\S]*?(?=^## |(?![\s\S]))/m;

/** The bullets of a skill's Avoid section (vb4 P2.5: the one avoid-list), or '' when it has none. */
export function avoidListOf(body: string): string {
  const section = body.match(AVOID)?.[0] ?? '';
  return section.split('\n').filter((l) => l.startsWith('- ')).join('\n');
}

/** The skill text without its Avoid section, for prompts that show `{{avoidList}}` themselves (the list appears once). */
export function withoutAvoid(body: string): string {
  return body.replace(AVOID, '');
}

/** `{{avoidList}}`: the Avoid section of the social-post-design skill, read for every prompt that names the tells. */
export function avoidList(rt: Runtime): string {
  // Only a run with another skill in its place has no such list (test D of the two-agent plan).
  return avoidListOf(rt.skills.load('social-post-design').body) || '(No list for this run: the design rules say when each thing belongs.)';
}

/**
 * A skill's body with the brand values filled in, and its `<name>@<version>` tag for traces. `withoutAvoidSection`
 * for a prompt that also has `{{avoidList}}`.
 */
export function skillText(rt: Runtime, name: string, opts: { withoutAvoidSection?: boolean } = {}): { text: string; tag: string } {
  const s = rt.skills.load(name);
  const body = opts.withoutAvoidSection ? withoutAvoid(s.body) : s.body;
  return { text: rt.prompts.fill(body, brandVars(rt.brand)), tag: `${s.name}@${s.version}` };
}

/** The skills an agent loads on demand: not core, and meant for it (`agent: null` is today's chat agent). */
export function onDemandSkills(rt: Runtime, agent: string | null = null): Skill[] {
  return rt.skills.list().filter((s) => !s.core && s.agent === agent);
}

/** One "- name: description" line per on-demand skill of the agent, or "(none)". */
export function onDemandSkillList(rt: Runtime, agent: string | null = null): string {
  const lines = onDemandSkills(rt, agent).map((s) => `- ${s.name}: ${s.description}`);
  return lines.length ? lines.join('\n') : '(none)';
}
