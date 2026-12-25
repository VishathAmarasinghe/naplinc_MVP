import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readCatalog, type CatalogEntry } from './build.ts';
import { loadTemplate, type Template } from './load.ts';
import type { FindResult, FindTemplates } from './search.ts';
import { isLive } from './sync.ts';

/** The templates in their files. Only published ones exist here, and no index is needed. */
export type TemplateShelf = {
  /** Every published template that passes its checks. */
  list(): Promise<CatalogEntry[]>;
  /** A template with its HTML, by folder name; null when there is no published one. */
  load(slug: string): Promise<Template | null>;
  /** The picture of a layout with its sample words; null when it was never drawn. */
  preview(slug: string, layoutId: string): Promise<Buffer | null>;
};
/** The same as the design agent uses them: also found by the index. */
export type TemplateLibrary = TemplateShelf & {
  find(query: FindTemplates): Promise<FindResult>;
};

export function templateShelf(catalog: string): TemplateShelf {
  const root = dirname(catalog);
  const list = async () => ((await readCatalog(catalog))?.templates ?? []).filter(isLive);
  const entry = async (slug: string) => (await list()).find((t) => t.slug === slug) ?? null;
  return {
    list,
    load: async (slug) => ((await entry(slug)) ? loadTemplate(root, slug) : null),
    preview: async (slug, layoutId) => {
      // The path comes from the catalog, never from what was asked.
      const layout = (await entry(slug))?.layouts.find((s) => s.id === layoutId);
      return layout ? readFile(join(root, layout.preview)).catch(() => null) : null;
    },
  };
}

export const templateLibrary = (catalog: string, index: Pick<TemplateLibrary, 'find'>): TemplateLibrary => ({ ...templateShelf(catalog), find: (q) => index.find(q) });
