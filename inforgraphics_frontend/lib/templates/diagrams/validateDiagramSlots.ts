import type {
  DiagramSlotKey,
  DiagramSlotPayload,
  DiagramSubcardItem,
  DiagramTemplateManifest,
  DiagramSlotValidationResult,
} from "./types";

export function validateDiagramSlots(
  manifest: DiagramTemplateManifest,
  slots: DiagramSlotPayload
): DiagramSlotValidationResult {
  const missing: DiagramSlotKey[] = [];
  const errors: string[] = [];

  for (const key of manifest.slots.required) {
    const value = slots[key];
    if (value === undefined || value === null || String(value).trim() === "") {
      missing.push(key);
      errors.push(`Missing required slot: ${key}`);
    }
  }

  if (manifest.repeatable) {
    for (const [repeatKey, config] of Object.entries(manifest.repeatable)) {
      const items = slots[repeatKey as keyof DiagramSlotPayload];
      if (!Array.isArray(items)) {
        errors.push(`Missing repeatable array: ${repeatKey}`);
        continue;
      }

      if (items.length < config.min) {
        errors.push(
          `${repeatKey}: expected at least ${config.min} items, got ${items.length}`
        );
      }

      if (items.length > config.max) {
        errors.push(
          `${repeatKey}: expected at most ${config.max} items, got ${items.length}`
        );
      }

      items.forEach((item, index) => {
        const record = item as DiagramSubcardItem;
        for (const slot of config.itemSlots.required) {
          const value = record[slot];
          if (value === undefined || value === null || String(value).trim() === "") {
            errors.push(`Missing ${repeatKey}[${index}].${slot}`);
          }
        }
      });
    }
  }

  return {
    valid: errors.length === 0,
    missing,
    errors,
  };
}
