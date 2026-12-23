import type {
  DiagramSlotPayload,
  DiagramTemplateManifest,
  RenderDiagramResult,
} from "./types";
import { expandRepeatBlocks } from "../shared/expandRepeatBlocks";
import { renderFlatSlots } from "../shared/renderFlatSlots";
import { enrichDiagramSlots } from "./renderDiagramGeometry";
import { validateDiagramSlots } from "./validateDiagramSlots";

export function renderDiagramTemplate(
  manifest: DiagramTemplateManifest,
  htmlTemplate: string,
  slots: DiagramSlotPayload
): RenderDiagramResult {
  const validation = validateDiagramSlots(manifest, slots);

  const enriched = enrichDiagramSlots(manifest.layout.diagramType, slots);
  const withRepeats = expandRepeatBlocks(htmlTemplate, enriched);
  const html = renderFlatSlots(withRepeats, enriched);

  return { html, validation };
}
