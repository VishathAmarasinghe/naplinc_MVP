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

/** A skill's body with the brand values filled in, and its `<name>@<version>` tag for traces. */
export function skillText(rt: Runtime, name: string): { text: string; tag: string } {
  const s = rt.skills.load(name);
  return { text: rt.prompts.fill(s.body, brandVars(rt.brand)), tag: `${s.name}@${s.version}` };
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
