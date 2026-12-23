import type { SpatialBlueprint, SpatialZone } from "../../layoutPlanner/schemas/spatialBlueprint.schema";
import type { SemanticLayoutSpec, SemanticBlock } from "../../shared/contracts/semanticLayoutSpec.schema";

export type SectionCompileJob = {
  partId: string;
  sectionId: string;
  parentSectionId?: string;
  nestedBandId?: string;
  kind: "nested_section" | "root_section";
  priority: number;
  zone: SpatialZone;
  layoutPatternId: string;
  blocks: SemanticBlock[];
};

export type SectionCompilePayload = {
  partId: string;
  sectionId: string;
  layoutPatternId: string;
  subgrid: { columns: number; rows: number };
  rootPlacement?: { rowStart: number; rowSpan: number };
  nestedZones?: SpatialZone["nestedZones"];
  blocks: SemanticBlock[];
  designIntent: SemanticLayoutSpec["designIntent"];
  icons: SemanticLayoutSpec["icons"];
  retryErrors?: string[];
};

function blocksForZone(
  spec: SemanticLayoutSpec,
  zone: SpatialZone,
  bandId?: string
): SemanticBlock[] {
  const section = spec.sections.find((s) => s.id === zone.sectionId);
  if (!section) return [];
  if (!bandId) return section.blocks;

  const band = zone.nestedZones?.find((b) => b.id === bandId);
  if (!band?.blockIds?.length) {
    const kpis = section.blocks.filter((b) => b.type === "kpi");
    if (bandId.includes("kpi") || band?.purpose === "proof-row") return kpis;
    return section.blocks;
  }

  return section.blocks.filter((_, i) => {
    const key = band.blockIds![i];
    if (key?.startsWith("kpi")) return section.blocks[i]?.type === "kpi";
    return true;
  });
}

function hasKpiBand(zone: SpatialZone): boolean {
  return (
    zone.nestedZones?.some(
      (b) =>
        b.purpose === "proof-row" ||
        b.id.includes("kpi") ||
        b.id.includes("stats")
    ) ?? false
  );
}

export function planSectionCompileJobs(
  spec: SemanticLayoutSpec,
  blueprint: SpatialBlueprint
): SectionCompileJob[] {
  const jobs: SectionCompileJob[] = [];
  const order = blueprint.flow.steps.length
    ? blueprint.flow.steps
    : blueprint.zones.map((z) => z.sectionId);

  let priority = 1;
  for (const sectionId of order) {
    const zone = blueprint.zones.find((z) => z.sectionId === sectionId);
    if (!zone) continue;

    const section = spec.sections.find((s) => s.id === sectionId);
    const kpis = section?.blocks.filter((b) => b.type === "kpi") ?? [];

    if (hasKpiBand(zone) && kpis.length > 0) {
      const band =
        zone.nestedZones?.find(
          (b) =>
            b.purpose === "proof-row" ||
            b.id.includes("kpi") ||
            b.id.includes("stats")
        ) ?? zone.nestedZones?.[zone.nestedZones.length - 1];
      if (band) {
        jobs.push({
          partId: `nested:${sectionId}:${band.id}`,
          sectionId: `${sectionId}-${band.id}`,
          parentSectionId: sectionId,
          nestedBandId: band.id,
          kind: "nested_section",
          priority: priority++,
          zone,
          layoutPatternId: "stats_row_cards",
          blocks: kpis,
        });
      }
    }

    jobs.push({
      partId: `section:${sectionId}`,
      sectionId,
      kind: "root_section",
      priority: priority++,
      zone,
      layoutPatternId: zone.layoutPatternId,
      blocks: blocksForZone(spec, zone),
    });
  }

  return jobs;
}

export function buildSectionCompilePayload(
  spec: SemanticLayoutSpec,
  job: SectionCompileJob,
  retryErrors?: string[]
): SectionCompilePayload {
  return {
    partId: job.partId,
    sectionId: job.sectionId,
    layoutPatternId: job.layoutPatternId,
    subgrid: {
      columns: 12,
      rows: job.kind === "nested_section" && job.nestedBandId
        ? job.zone.nestedZones?.find((b) => b.id === job.nestedBandId)?.rowSpan ??
          4
        : job.zone.rowSpan,
    },
    rootPlacement:
      job.kind === "root_section"
        ? { rowStart: job.zone.rowStart, rowSpan: job.zone.rowSpan }
        : undefined,
    nestedZones: job.kind === "root_section" ? job.zone.nestedZones : undefined,
    blocks: job.blocks,
    designIntent: spec.designIntent,
    icons: spec.icons,
    retryErrors,
  };
}
