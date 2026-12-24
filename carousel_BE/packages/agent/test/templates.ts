import { fileURLToPath } from 'node:url';
import type { StyleSheet } from '@vb/schema';
import { templateLibrary, type FindResult, type FoundSlide, type TemplateLibrary } from '@vb/templates';

/** The real templates of the project with a scripted search: no Qdrant and no embeddings in tests. */
export const CATALOG = fileURLToPath(new URL('../../../templates/catalog.json', import.meta.url));

export function testLibrary(over: { found?: [slug: string, score: number][]; slides?: [slug: string, slide: string, score: number][]; down?: boolean } = {}): TemplateLibrary {
  const lib: TemplateLibrary = templateLibrary(CATALOG, {
    find: async (): Promise<FindResult> => {
      const all = await lib.list();
      if (over.down) return { ranked: false, found: all.map((template) => ({ score: null, template })), problem: 'Qdrant does not answer' };
      return { ranked: true, found: (over.found ?? [['beige-line-art', 0.62]]).map(([slug, score]) => ({ score, template: all.find((t) => t.slug === slug)! })) };
    },
    findSlides: async (): Promise<FoundSlide[]> => {
      if (over.down) throw new Error('Qdrant does not answer');
      const all = await lib.list();
      return (over.slides ?? [['navy-data-charts', 'middle-number', 0.5]]).map(([slug, id, score]) => { const template = all.find((t) => t.slug === slug)!; return { score, template, slide: template.slides.find((s) => s.id === id)! }; });
    },
  });
  return lib;
}

export type Origin = NonNullable<StyleSheet['origin']>;
