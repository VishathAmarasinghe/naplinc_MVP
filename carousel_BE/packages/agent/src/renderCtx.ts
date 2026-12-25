import { runLayoutChecks } from '@vb/checks';
import { renderPage, type RenderCtx, type RenderMode } from '@vb/renderer';
import type { CheckItem, Design, PageMeasurement } from '@vb/schema';
import type { Runtime } from './runtime.ts';

export const SERVER_FILES_BASE = 'http://vb.local/files';

/** The server's render context: files come from the measurer's virtual host. */
export async function serverRenderCtx(rt: Runtime, projectId: string, mode: RenderMode): Promise<RenderCtx> {
  const assets = await rt.store.listAssets(projectId);
  const sizes: RenderCtx['assets'] = {};
  for (const [id, a] of Object.entries(assets)) sizes[id] = { width: a.width, height: a.height, brightness: a.brightness };
  return {
    brand: rt.brand,
    icon: (name) => rt.icons.get(name),
    assetUrl: (id) => `${SERVER_FILES_BASE}/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assets[id]?.preview ?? id)}`,
    assets: sizes,
    filesBaseUrl: SERVER_FILES_BASE,
    mode,
  };
}

/** Render and measure pages of a design in Playwright (every page when pageIds is omitted), keyed in the order asked for. */
export async function measureDesign(
  rt: Runtime, projectId: string, design: Design, pageIds?: string[],
): Promise<Record<string, { html: string; m: PageMeasurement }>> {
  return measureWith(rt, await serverRenderCtx(rt, projectId, 'export'), design, pageIds);
}

/** The same for slides that belong to no project yet. */
export async function measureWith(rt: Pick<Runtime, 'measurer'>, ctx: RenderCtx, design: Design, pageIds?: string[]): Promise<Record<string, { html: string; m: PageMeasurement }>> {
  const ids = pageIds && pageIds.length ? pageIds : design.pages.map((p) => p.id);
  // Entries in page order, not in the order the measures finish: role consistency takes its reference from the first pages.
  return Object.fromEntries(await Promise.all(ids.map(async (id) => {
    const html = renderPage(design, id, ctx);
    return [id, { html, m: await rt.measurer.measure(html, id) }] as const;
  })));
}

/** Layout check items per page, in the design's page order. */
export async function layoutCheck(rt: Runtime, projectId: string, design: Design, pageIds?: string[]): Promise<{ pageId: string; items: CheckItem[] }[]> {
  const measured = await measureDesign(rt, projectId, design, pageIds);
  return design.pages.filter((p) => measured[p.id]).map((p) => ({ pageId: p.id, items: runLayoutChecks(design, p.id, measured[p.id]!.m, rt.brand) }));
}
