import type { NestedZoneDraft } from "../../schemas/spatialDecisionsDraft.schema";
import type { NestedZone } from "../../schemas/spatialBlueprint.schema";

function zonesOverlap(a: { rowStart: number; rowEnd: number }, b: { rowStart: number; rowEnd: number }): boolean {
  return a.rowStart <= b.rowEnd && b.rowStart <= a.rowEnd;
}

export function finalizeNestedZones(
  drafts: NestedZoneDraft[] | undefined,
  parentRowSpan: number
): NestedZone[] | undefined {
  if (!drafts?.length) return undefined;

  const normalized = drafts.map((d) => {
    let rowStart = Math.max(1, d.rowStart);
    let rowSpan = Math.max(1, d.rowSpan);
    if (rowStart + rowSpan - 1 > parentRowSpan) {
      rowSpan = Math.max(1, parentRowSpan - rowStart + 1);
    }
  return {
      id: d.id,
      purpose: d.purpose,
      rowStart,
      rowSpan,
      rowEnd: rowStart + rowSpan - 1,
      blockIds: d.blockIds,
    };
  });

  for (let i = 0; i < normalized.length; i += 1) {
    for (let j = i + 1; j < normalized.length; j += 1) {
      if (zonesOverlap(normalized[i]!, normalized[j]!)) {
        normalized[j]!.rowStart = normalized[i]!.rowEnd + 1;
        normalized[j]!.rowEnd = normalized[j]!.rowStart + normalized[j]!.rowSpan - 1;
      }
    }
  }

  return normalized.filter((z) => z.rowStart <= parentRowSpan && z.rowSpan >= 1);
}

export function validateNestedZones(
  nestedZones: NestedZone[] | undefined,
  parentRowSpan: number
): string[] {
  const errors: string[] = [];
  if (!nestedZones?.length) return errors;

  for (const zone of nestedZones) {
    if (zone.rowStart < 1) errors.push(`Nested zone ${zone.id}: rowStart must be >= 1`);
    if (zone.rowSpan < 1) errors.push(`Nested zone ${zone.id}: rowSpan must be >= 1`);
    if (zone.rowEnd > parentRowSpan) {
      errors.push(`Nested zone ${zone.id}: exceeds parent rowSpan ${parentRowSpan}`);
    }
  }

  for (let i = 0; i < nestedZones.length; i += 1) {
    for (let j = i + 1; j < nestedZones.length; j += 1) {
      if (zonesOverlap(nestedZones[i]!, nestedZones[j]!)) {
        errors.push(`Nested zones ${nestedZones[i]!.id} and ${nestedZones[j]!.id} overlap`);
      }
    }
  }

  return errors;
}
