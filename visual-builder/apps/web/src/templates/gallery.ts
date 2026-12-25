import type { PostTemplateCard, TemplateDensity } from '@vb/schema';

export type Filter = { style: string | null; density: TemplateDensity | null };
export const NO_FILTER: Filter = { style: null, density: null };
export const DENSITY_NAMES: Record<TemplateDensity, string> = { short: 'Few words', normal: 'Medium', detailed: 'Many words' };

/** A search orders all templates; the ones far down are no answer to it. */
export const SEARCH_SHOWN = 24;

export const filtered = (list: PostTemplateCard[], by: Filter): PostTemplateCard[] =>
  list.filter((t) => (!by.style || t.styleTags.includes(by.style)) && (!by.density || t.density === by.density));

/** What the gallery shows: everything that passes the filters, or the best of a search among it. */
export function shown(list: PostTemplateCard[], by: Filter, found: string[] | null): PostTemplateCard[] {
  const fit = filtered(list, by);
  return found ? found.flatMap((slug) => fit.find((t) => t.slug === slug) ?? []).slice(0, SEARCH_SHOWN) : fit;
}

/** The values of one filter that still find something beside the other one. */
export const stylesOf = (list: PostTemplateCard[], by: Filter): string[] => [...new Set(filtered(list, { ...by, style: null }).flatMap((t) => t.styleTags))].sort();
export const densitiesOf = (list: PostTemplateCard[], by: Filter): TemplateDensity[] => {
  const some = new Set(filtered(list, { ...by, density: null }).map((t) => t.density));
  return (Object.keys(DENSITY_NAMES) as TemplateDensity[]).filter((d) => some.has(d));
};

export const tagName = (tag: string): string => { const s = tag.replace(/-/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

/** The template's name, with a number when a project already has it. */
export function freeName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}
