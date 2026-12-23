import type { DiagramSlotKey, DiagramSlotPayload } from "./types";
import generatedSampleSlots from "./generatedSampleSlots.json";

export const DIAGRAM_TEMPLATE_SAMPLE_SLOTS: Record<string, DiagramSlotPayload> =
  generatedSampleSlots as unknown as Record<string, DiagramSlotPayload>;

export function getSampleSlotsForDiagram(
  templateId: string,
  required: DiagramSlotKey[],
  optional: DiagramSlotKey[] = []
): DiagramSlotPayload {
  const preset = DIAGRAM_TEMPLATE_SAMPLE_SLOTS[templateId] ?? {};
  const keys = [...required, ...optional];
  const result: DiagramSlotPayload = { ...preset };

  for (const key of keys) {
    const existing = result[key];
    if (Array.isArray(existing)) continue;
    if (typeof existing === "string" && existing.trim()) continue;
    result[key] = fallbackSlotValue(key);
  }

  return result;
}

function fallbackSlotValue(key: DiagramSlotKey): string {
  if (key === "title") return "Diagram title";
  if (key === "subtitle") return "Supporting context";
  if (key === "inputsTitle") return "Inputs";
  if (key === "outputsTitle") return "Outputs";
  if (key === "centerLabel") return "Total";
  if (key === "centerValue") return "100";
  return key;
}
