import type { CanvasPreset } from "@/types/infographic";
import { parsePlaceholderBounds } from "./parsePlaceholderBounds";
import {
  buildSvgDiagramArtboardDocument,
  renderSvgDiagramPreview,
} from "./renderSvgDiagramPreview";
import { getSampleSlotsForSvgDiagram } from "./sampleSlots";
import type {
  SvgDiagramCatalog,
  SvgDiagramSlotPayload,
  SvgDiagramTemplateBundle,
} from "./types";

const CATALOG_URL = "/templates/svg-diagrams/catalog.json";

let catalogCache: SvgDiagramCatalog | null = null;

export async function loadSvgDiagramCatalog(): Promise<SvgDiagramCatalog> {
  if (catalogCache) return catalogCache;
  const res = await fetch(CATALOG_URL);
  if (!res.ok) throw new Error(`Failed to load ${CATALOG_URL}`);
  catalogCache = (await res.json()) as SvgDiagramCatalog;
  return catalogCache;
}

export async function loadSvgDiagramBundle(
  templateId: string
): Promise<SvgDiagramTemplateBundle> {
  const catalog = await loadSvgDiagramCatalog();
  const entry = catalog.templates.find((t) => t.id === templateId);
  if (!entry) throw new Error(`Unknown SVG diagram template: ${templateId}`);
  if (!entry.hasAssets) {
    throw new Error(`Assets not imported for template: ${templateId}`);
  }

  const [svgRes, metaRes] = await Promise.all([
    fetch(entry.assetPaths.svg),
    fetch(entry.assetPaths.meta),
  ]);

  if (!svgRes.ok || !metaRes.ok) {
    throw new Error(`Failed to load assets for ${templateId}`);
  }

  const [svg, meta] = await Promise.all([svgRes.text(), metaRes.json()]);
  const bounds = parsePlaceholderBounds(meta);

  return { entry, svg, meta, bounds };
}

export type BuildSvgDiagramPreviewInput = {
  templateId: string;
  slots?: SvgDiagramSlotPayload;
  preset: CanvasPreset;
};

export async function buildSvgDiagramPreviewDocument(
  input: BuildSvgDiagramPreviewInput
): Promise<{
  html: string;
  css: string;
  templateId: string;
  width: number;
  height: number;
}> {
  const bundle = await loadSvgDiagramBundle(input.templateId);
  const slots =
    input.slots ??
    getSampleSlotsForSvgDiagram(
      input.templateId,
      bundle.entry.placeholderKeys
    );

  const rendered = renderSvgDiagramPreview(bundle, slots);
  const doc = buildSvgDiagramArtboardDocument(rendered);

  return {
    ...doc,
    templateId: input.templateId,
    width: rendered.width,
    height: rendered.height,
  };
}

export function clearSvgDiagramCatalogCache(): void {
  catalogCache = null;
}
