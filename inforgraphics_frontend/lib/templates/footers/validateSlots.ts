import type {
  FooterSlotPayload,
  FooterTemplateManifest,
  SlotValidationResult,
} from "./types";

export function validateSlots(
  manifest: FooterTemplateManifest,
  slots: FooterSlotPayload
): SlotValidationResult {
  const missing: SlotValidationResult["missing"] = [];
  const errors: string[] = [];

  for (const key of manifest.slots.required) {
    const value = slots[key];
    if (value === undefined || value === null || String(value).trim() === "") {
      missing.push(key);
      errors.push(`Missing required slot: ${key}`);
    }
  }

  return {
    valid: missing.length === 0,
    missing,
    errors,
  };
}
