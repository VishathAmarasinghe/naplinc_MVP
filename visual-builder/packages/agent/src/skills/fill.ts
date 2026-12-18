import type { BrandKit } from '@vb/schema';
import type { Runtime } from '../runtime.ts';

/** The brand values skills and prompts are filled with. */
export function brandVars(brand: BrandKit): Record<string, string> {
  return {
    typeScale: Object.entries(brand.typeScale).map(([k, v]) => `${k} ${v}px`).join(', '),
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

/** One "- name: description" line per on-demand skill, or "(none)". */
export function onDemandSkillList(rt: Runtime): string {
  const lines = rt.skills.list().filter((s) => !s.core).map((s) => `- ${s.name}: ${s.description}`);
  return lines.length ? lines.join('\n') : '(none)';
}
