import { expandRepeatBlocks } from "../shared/expandRepeatBlocks";
import { renderFlatSlots } from "../shared/renderFlatSlots";

export type CardManifest = {
  id: string;
  files: { html: string; css: string };
  slots: { required: string[]; optional?: string[] };
  repeatable?: Record<
    string,
    { min: number; max: number; itemSlots: { required: string[]; optional?: string[] } }
  >;
};

export function validateCardSlots(
  manifest: CardManifest,
  slots: Record<string, unknown>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const key of manifest.slots.required) {
    const value = slots[key];
    if (value === undefined || value === null || String(value).trim() === "") {
      errors.push(`Missing required slot: ${key}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function renderCardHtml(
  manifest: CardManifest,
  htmlTemplate: string,
  slots: Record<string, unknown>
): { html: string; validation: { valid: boolean; errors: string[] } } {
  const validation = validateCardSlots(manifest, slots);
  const withRepeats = expandRepeatBlocks(htmlTemplate, slots);
  const html = renderFlatSlots(withRepeats, slots);
  return { html, validation };
}
