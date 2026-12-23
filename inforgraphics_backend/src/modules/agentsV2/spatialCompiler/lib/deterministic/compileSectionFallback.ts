import type { LayoutNode } from "../../../../agents/layoutCompiler/types/layoutDocument.types";
import type { SemanticBlock } from "../../../shared/contracts/semanticLayoutSpec.schema";
import type { SectionCompilePayload } from "../../input/planSectionCompileJobs";

const DEFAULT_ICON = { prefix: "material-symbols", name: "verified" } as const;

function iconForBlock(
  block: SemanticBlock,
  icons: SectionCompilePayload["icons"]
): { prefix: string; name: string } {
  const iconKey = "iconKey" in block ? block.iconKey : undefined;
  if (iconKey && icons[iconKey]) return icons[iconKey]!;

  const iconQuery = "iconQuery" in block ? block.iconQuery : undefined;
  if (iconQuery && icons[iconQuery]) return icons[iconQuery]!;

  return { ...DEFAULT_ICON };
}

function heroSupportingText(
  blocks: SemanticBlock[]
): Extract<SemanticBlock, { type: "text" }> | undefined {
  const titleIdx = blocks.findIndex((b) => b.type === "text" && b.role === "title");
  const subtitle = blocks.find((b) => b.type === "text" && b.role === "subtitle");
  if (subtitle && subtitle.type === "text") return subtitle;

  const body = blocks.find(
    (b, i) =>
      b.type === "text" &&
      b.role === "body" &&
      (titleIdx < 0 || i > titleIdx)
  );
  return body && body.type === "text" ? body : undefined;
}

function textComponent(
  id: string,
  content: string,
  role: string,
  grid: LayoutNode["grid"],
  typography: Record<string, unknown>
): LayoutNode {
  return {
    id,
    type: "component",
    grid,
    component: {
      kind: "text",
      role,
      content,
      typography,
    },
  };
}

function statCard(
  block: Extract<SemanticBlock, { type: "kpi" }>,
  grid: LayoutNode["grid"],
  icons: SectionCompilePayload["icons"]
): LayoutNode {
  const icon = iconForBlock(block, icons);
  const id = `stat-${block.value.replace(/\W/g, "").slice(0, 8) || "card"}`;
  return {
    id,
    type: "card",
    grid,
    card: { variant: "elevated", semantic: "statistic", layout: "vertical" },
    children: [
      {
        id: `${id}-icon`,
        type: "component",
        grid: { colStart: 1, colSpan: grid!.colSpan, rowStart: 1, rowSpan: 2 },
        component: { kind: "icon", icon },
      },
      {
        id: `${id}-value`,
        type: "component",
        grid: { colStart: 1, colSpan: grid!.colSpan, rowStart: 3, rowSpan: 1 },
        component: {
          kind: "text",
          role: "stat",
          content: block.value,
          typography: { variant: "stat", bold: true, textAlign: "center" },
        },
      },
      {
        id: `${id}-label`,
        type: "component",
        grid: { colStart: 1, colSpan: grid!.colSpan, rowStart: 4, rowSpan: 1 },
        component: {
          kind: "text",
          role: "label",
          content: block.label,
          typography: {
            variant: "label",
            textTransform: "uppercase",
            textAlign: "center",
            fontWeight: 500,
          },
        },
      },
    ],
  };
}

function buildStatsRow(payload: SectionCompilePayload): LayoutNode {
  const kpis = payload.blocks.filter((b) => b.type === "kpi");
  const count = Math.min(Math.max(kpis.length, 1), 4);
  const colSpan = Math.floor(12 / count);
  const rowSpan = payload.subgrid.rows;

  const band = payload.nestedZones?.find(
    (b) => b.purpose === "proof-row" || b.id.includes("kpi") || b.id.includes("stats")
  );

  const children = kpis.slice(0, count).map((block, i) =>
    statCard(
      block,
      { colStart: i * colSpan + 1, colSpan, rowStart: 1, rowSpan: 4 },
      payload.icons
    )
  );

  return {
    id: payload.sectionId,
    type: "section",
    sectionKey: payload.sectionId,
    grid: band
      ? { colStart: 1, colSpan: 12, rowStart: band.rowStart, rowSpan: band.rowSpan }
      : { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: rowSpan },
    subgrid: { columns: 12, rows: band?.rowSpan ?? rowSpan },
    children,
  };
}

function sectionRootGrid(payload: SectionCompilePayload): LayoutNode["grid"] {
  const rowSpan = payload.rootPlacement?.rowSpan ?? payload.subgrid.rows;
  return { colStart: 1, colSpan: 12, rowStart: 1, rowSpan };
}

function buildHeroLike(payload: SectionCompilePayload): LayoutNode {
  const rowSpan = payload.rootPlacement?.rowSpan ?? payload.subgrid.rows;
  const children: LayoutNode[] = [];

  const title = payload.blocks.find((b) => b.type === "text" && b.role === "title");
  const subtitle = heroSupportingText(payload.blocks);
  const titleBand = payload.nestedZones?.find((b) => b.purpose === "primary-hook" || b.id.includes("headline"));
  const subtitleBand = payload.nestedZones?.find((b) => b.purpose === "supporting-copy" || b.id.includes("subtitle"));

  if (title && title.type === "text") {
    children.push(
      textComponent(
        `${payload.sectionId}-title`,
        title.content,
        "title",
        {
          colStart: 1,
          colSpan: 12,
          rowStart: titleBand?.rowStart ?? 2,
          rowSpan: titleBand?.rowSpan ?? 4,
        },
        { variant: "title", fontWeight: 800, textAlign: "center" }
      )
    );
  }

  if (subtitle && subtitle.type === "text") {
    children.push(
      textComponent(
        `${payload.sectionId}-subtitle`,
        subtitle.content,
        "subtitle",
        {
          colStart: 2,
          colSpan: 10,
          rowStart: subtitleBand?.rowStart ?? 6,
          rowSpan: subtitleBand?.rowSpan ?? 2,
        },
        { variant: "subtitle", italic: true, textAlign: "center" }
      )
    );
  }

  return {
    id: payload.sectionId,
    type: "section",
    sectionKey: payload.sectionId,
    grid: sectionRootGrid(payload),
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildFeaturesRow(payload: SectionCompilePayload): LayoutNode {
  const features = payload.blocks.filter((b) => b.type === "feature");
  const rowSpan = payload.rootPlacement?.rowSpan ?? payload.subgrid.rows;
  const count = Math.min(Math.max(features.length, 1), 4);
  const colSpan = Math.floor(12 / count);

  const children = features.slice(0, count).map((block, i) => {
    const id = `${payload.sectionId}-feature-${i + 1}`;
    const icon = iconForBlock(block, payload.icons);
    return {
      id,
      type: "card" as const,
      grid: { colStart: i * colSpan + 1, colSpan, rowStart: 2, rowSpan: rowSpan - 2 },
      card: { variant: "elevated", semantic: "feature", layout: "vertical" },
      children: [
        {
          id: `${id}-icon`,
          type: "component" as const,
          grid: { colStart: 1, colSpan, rowStart: 1, rowSpan: 2 },
          component: { kind: "icon", icon },
        },
        {
          id: `${id}-label`,
          type: "component" as const,
          grid: { colStart: 1, colSpan, rowStart: 3, rowSpan: 2 },
          component: {
            kind: "text",
            role: "body",
            content: block.content,
            typography: { variant: "body", textAlign: "center" },
          },
        },
      ],
    };
  });

  return {
    id: payload.sectionId,
    type: "section",
    sectionKey: payload.sectionId,
    grid: sectionRootGrid(payload),
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildFooterBody(payload: SectionCompilePayload): LayoutNode {
  const body = payload.blocks.find((b) => b.type === "text");
  const content = body && body.type === "text" ? body.content : "Closing takeaway.";
  const rowSpan = payload.rootPlacement?.rowSpan ?? payload.subgrid.rows;

  return {
    id: payload.sectionId,
    type: "section",
    sectionKey: payload.sectionId,
    grid: sectionRootGrid(payload),
    subgrid: { columns: 12, rows: rowSpan },
    children: [
      textComponent(
        `${payload.sectionId}-body`,
        content,
        "body",
        { colStart: 2, colSpan: 10, rowStart: 2, rowSpan: Math.max(2, rowSpan - 2) },
        { variant: "body", textAlign: "center" }
      ),
    ],
  };
}

export function compileSectionFallback(payload: SectionCompilePayload): LayoutNode {
  switch (payload.layoutPatternId) {
    case "stats_row_cards":
      return buildStatsRow(payload);
    case "features_row_icons":
      return buildFeaturesRow(payload);
    case "footer_body":
      return buildFooterBody(payload);
    case "hero_title_subtitle_stats":
    case "hero_title_subtitle":
      return buildHeroLike(payload);
    default:
      if (payload.blocks.some((b) => b.type === "kpi")) return buildStatsRow(payload);
      if (payload.blocks.some((b) => b.type === "feature")) return buildFeaturesRow(payload);
      return buildFooterBody(payload);
  }
}

export { sectionNodeToInsertPatch } from "../patchFromSection";
