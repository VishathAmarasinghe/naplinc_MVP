import type { CardSlotKey, CardSlotPayload } from "./types";
import generatedSampleSlots from "./generatedSampleSlots.json";

export const CARD_TEMPLATE_SAMPLE_SLOTS: Record<string, CardSlotPayload> =
  generatedSampleSlots as unknown as Record<string, CardSlotPayload>;

export function getSampleSlotsForCard(
  templateId: string,
  required: CardSlotKey[],
  optional: CardSlotKey[] = []
): CardSlotPayload {
  const preset = CARD_TEMPLATE_SAMPLE_SLOTS[templateId] ?? {};
  const keys = [...required, ...optional];
  const result: CardSlotPayload = { ...preset };

  for (const key of keys) {
    const existing = result[key];
    if (Array.isArray(existing)) continue;
    if (typeof existing === "string" && existing.trim()) continue;
    result[key] = fallbackSlotValue(key);
  }

  return result;
}

function fallbackSlotValue(key: CardSlotKey): string {
  if (key === "headerTitle") return "Card Title";
  if (key.startsWith("item") && key.endsWith("Number")) return key.replace(/\D/g, "") || "1";
  if (key.startsWith("item") && key.endsWith("GutterIcon")) return "◆";
  if (key.startsWith("item") && key.endsWith("Lead")) return "Key insight";
  if (key.startsWith("step") && key.endsWith("Number")) return key.replace(/\D/g, "") || "1";
  if (key.startsWith("step") && key.endsWith("Title")) return "Step title.";
  if (key.startsWith("step") && key.endsWith("Body")) return "Supporting detail.";
  if (key.startsWith("feature") && key.endsWith("Icon")) return "";
  if (key.startsWith("feature") && key.endsWith("Body")) return "Feature description text.";
  if (key.includes("Title")) return "Item title";
  if (key.includes("Body")) return "Supporting description text.";
  if (key.includes("Text")) return "List item text";
  if (key.includes("Label")) return "Label";
  if (key.includes("Value")) return "00%";
  if (key.startsWith("cell")) return "Grid cell";
  if (key.startsWith("feature")) return "Feature";
  if (key === "formula") return "A + B = Result";
  if (key === "col1Header") return "Column A";
  if (key === "col2Header") return "Column B";
  return key;
}
