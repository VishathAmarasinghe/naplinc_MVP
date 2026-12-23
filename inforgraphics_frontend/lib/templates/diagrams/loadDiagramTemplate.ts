import type {
  BuildDiagramPreviewInput,
  DiagramPreviewDocument,
  DiagramTemplateBundle,
  DiagramTemplateCatalog,
  DiagramTemplateManifest,
} from "./types";
import { renderDiagramTemplate } from "./renderDiagramTemplate";
import { getSampleSlotsForDiagram } from "./sampleSlots";

const CATALOG_URL = "/templates/diagrams/catalog.json";
const SHARED_CSS_FILES = [
  "/templates/shared/tokens.css",
  "/templates/shared/diagram-base.css",
  "/templates/shared/diagram-v1.css",
] as const;

let catalogCache: DiagramTemplateCatalog | null = null;
let sharedCssCache: string | null = null;

export async function loadDiagramCatalog(): Promise<DiagramTemplateCatalog> {
  if (catalogCache) return catalogCache;

  const res = await fetch(CATALOG_URL);
  if (!res.ok) {
    throw new Error(`Failed to load diagram catalog (${CATALOG_URL})`);
  }

  catalogCache = (await res.json()) as DiagramTemplateCatalog;
  return catalogCache;
}

export async function loadSharedDiagramCss(): Promise<string> {
  if (sharedCssCache) return sharedCssCache;

  const parts = await Promise.all(
    SHARED_CSS_FILES.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to load ${url}`);
      return res.text();
    })
  );

  sharedCssCache = parts.join("\n\n");
  return sharedCssCache;
}

export async function loadDiagramTemplateManifest(
  templateId: string
): Promise<DiagramTemplateManifest> {
  const res = await fetch(`/templates/diagrams/${templateId}/manifest.json`);
  if (!res.ok) {
    throw new Error(`Failed to load manifest for ${templateId}`);
  }
  return (await res.json()) as DiagramTemplateManifest;
}

export async function loadDiagramTemplateBundle(
  templateId: string
): Promise<DiagramTemplateBundle> {
  const manifest = await loadDiagramTemplateManifest(templateId);
  const base = `/templates/diagrams/${templateId}`;

  const [htmlRes, cssRes] = await Promise.all([
    fetch(`${base}/${manifest.files.html}`),
    fetch(`${base}/${manifest.files.css}`),
  ]);

  if (!htmlRes.ok || !cssRes.ok) {
    throw new Error(`Failed to load template files for ${templateId}`);
  }

  const [html, css] = await Promise.all([htmlRes.text(), cssRes.text()]);
  return { manifest, html, css };
}

export async function buildDiagramPreviewDocument(
  input: BuildDiagramPreviewInput
): Promise<DiagramPreviewDocument> {
  const bundle = await loadDiagramTemplateBundle(input.templateId);
  const sharedCss = await loadSharedDiagramCss();

  const slots =
    Object.keys(input.slots).length > 0
      ? input.slots
      : getSampleSlotsForDiagram(
          input.templateId,
          bundle.manifest.slots.required,
          bundle.manifest.slots.optional
        );

  const rendered = renderDiagramTemplate(bundle.manifest, bundle.html, slots);

  const html = `<div class="diag-preview-wrap" data-type="container">${rendered.html}</div>`;
  const css = `${sharedCss}\n\n${bundle.css}`;

  return {
    html,
    css,
    templateId: input.templateId,
    validation: rendered.validation,
  };
}

export function clearDiagramTemplateCaches(): void {
  catalogCache = null;
  sharedCssCache = null;
}
