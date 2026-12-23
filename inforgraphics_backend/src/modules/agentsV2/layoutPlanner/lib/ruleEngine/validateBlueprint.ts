import type { SpatialBlueprint } from "../../schemas/spatialBlueprint.schema";
import { ALLOWED_LAYOUT_PATTERNS } from "../../schemas/spatialBlueprint.schema";

export function validateBlueprint(blueprint: SpatialBlueprint): string[] {
  const errors: string[] = [];

  if (blueprint.zones.length < 1) {
    errors.push("At least one zone required.");
  }

  const ids = new Set<string>();
  for (const zone of blueprint.zones) {
    if (ids.has(zone.sectionId)) {
      errors.push(`Duplicate sectionId: ${zone.sectionId}`);
    }
    ids.add(zone.sectionId);

    if (!ALLOWED_LAYOUT_PATTERNS.includes(zone.layoutPatternId as (typeof ALLOWED_LAYOUT_PATTERNS)[number])) {
      errors.push(`Unknown layoutPatternId: ${zone.layoutPatternId}`);
    }

    if (zone.rowStart < 1) errors.push(`${zone.sectionId}: invalid rowStart`);
    if (zone.rowSpan < 1) errors.push(`${zone.sectionId}: invalid rowSpan`);
    if (zone.rowEnd > 24) errors.push(`${zone.sectionId}: rowEnd exceeds canvas`);
  }

  for (let i = 0; i < blueprint.zones.length; i += 1) {
    for (let j = i + 1; j < blueprint.zones.length; j += 1) {
      const a = blueprint.zones[i]!;
      const b = blueprint.zones[j]!;
      if (a.rowStart <= b.rowEnd && b.rowStart <= a.rowEnd) {
        errors.push(`Root zones ${a.sectionId} and ${b.sectionId} overlap`);
      }
    }
  }

  if (blueprint.meta.rowBudgetSum > 24) {
    errors.push(`Row budget sum ${blueprint.meta.rowBudgetSum} exceeds 24`);
  }

  return errors;
}
