import type {
  HeaderSlotKey,
  HeaderSlotPayload,
  HeaderTemplateManifest,
  SlotValidationResult,
} from "./types";

export function validateSlots(
  manifest: HeaderTemplateManifest,
  slots: HeaderSlotPayload
): SlotValidationResult {
  const missing: HeaderSlotKey[] = [];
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
