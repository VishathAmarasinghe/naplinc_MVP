import type { LayoutDocument } from "../types";
import type { LayoutNode, GridPlacement } from "../types/layoutDocument.types";
import { layoutDocumentSchema } from "../schemas/layoutDocument.schema";
import type { StrategistHandoff } from "../../contentStrategist/types";
import { attachLayoutDesignSystem } from "./attachLayoutDesignSystem";
import { createLayoutScaffold } from "./layoutScaffold";

type HandoffSection = StrategistHandoff["sections"][number];
type HandoffBlock = HandoffSection["blocks"][number];
type NestedSection = NonNullable<HandoffSection["nestedSections"]>[number];

const CANVAS_PX: Record<string, { widthPx: number; heightPx: number }> = {
  linkedin_1_1: { widthPx: 1080, heightPx: 1080 },
  linkedin_4_5: { widthPx: 1080, heightPx: 1350 },
};

function blockTextContent(content: HandoffBlock["content"]): string {
  if (typeof content === "string") return content;
  return `${content.value} ${content.label}`.trim();
}

function kpiParts(content: HandoffBlock["content"]): { value: string; label: string } {
  if (typeof content === "object" && content !== null && "value" in content) {
    return { value: content.value, label: content.label };
  }
  return { value: "—", label: "Metric" };
}

function typographyFromBlock(
  block: HandoffBlock,
  defaults: Record<string, unknown>
): Record<string, unknown> {
  const hints = block.typographyHints ?? {};
  return { ...defaults, ...hints };
}

function buildTextComponent(
  block: HandoffBlock,
  grid: GridPlacement,
  defaults: Record<string, unknown>
): LayoutNode {
  const role = block.textRole ?? "body";
  return {
    id: block.blockId,
    type: "component",
    grid,
    component: {
      kind: "text",
      role,
      content: blockTextContent(block.content),
      typography: typographyFromBlock(block, defaults),
    },
  };
}

function buildStatCard(
  block: HandoffBlock,
  grid: GridPlacement,
  iconPrefix: string
): LayoutNode {
  const { value, label } = kpiParts(block.content);
  const variant = block.cardVariantHint ?? "elevated";
  const iconName = block.iconSemantic?.name ?? "verified";

  return {
    id: block.blockId,
    type: "card",
    grid,
    card: { variant, semantic: "statistic", layout: "vertical" },
    children: [
      {
        id: `${block.blockId}-icon`,
        type: "component",
        grid: { colStart: 1, colSpan: grid.colSpan, rowStart: 1, rowSpan: 2 },
        component: {
          kind: "icon",
          icon: { prefix: iconPrefix, name: iconName },
        },
      },
      {
        id: `${block.blockId}-value`,
        type: "component",
        grid: { colStart: 1, colSpan: grid.colSpan, rowStart: 3, rowSpan: 1 },
        component: {
          kind: "text",
          role: "stat",
          content: value,
          typography: {
            variant: "stat",
            bold: true,
            textAlign: "center",
          },
        },
      },
      {
        id: `${block.blockId}-label`,
        type: "component",
        grid: { colStart: 1, colSpan: grid.colSpan, rowStart: 4, rowSpan: 1 },
        component: {
          kind: "text",
          role: "label",
          content: label,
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

export function buildNestedSectionNodeFromHandoff(
  nested: NestedSection,
  iconPrefix: string,
  parentRowSpan: number
): LayoutNode {
  const node = buildStatsRowSection(nested, iconPrefix);
  node.grid = {
    colStart: 1,
    colSpan: 12,
    rowStart: Math.max(1, parentRowSpan - nested.rowSpanHint),
    rowSpan: nested.rowSpanHint,
  };
  node.subgrid = { columns: 12, rows: nested.rowSpanHint };
  return node;
}

function buildStatsRowSection(
  section: NestedSection,
  iconPrefix: string
): LayoutNode {
  const kpiBlocks = (section.blocks as HandoffBlock[]).filter(
    (b) => b.blockType === "kpi_block"
  );
  const count = Math.min(Math.max(kpiBlocks.length, 1), 4);
  const colSpan = Math.floor(12 / count);

  const children: LayoutNode[] = [];
  kpiBlocks.slice(0, count).forEach((block: HandoffBlock, index: number) => {
    const colStart = index * colSpan + 1;
    children.push(
      buildStatCard(
        block,
        { colStart, colSpan, rowStart: 1, rowSpan: 4 },
        iconPrefix
      )
    );
  });

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart: 10, rowSpan: section.rowSpanHint },
    subgrid: { columns: 12, rows: section.rowSpanHint },
    children,
  };
}

function buildHeroTitleOnly(section: HandoffSection, rowStart: number): LayoutNode {
  const rowSpan = section.rowSpanHint;
  const blocks = section.blocks as HandoffBlock[];
  const textBlocks = blocks.filter((b) => b.blockType !== "kpi_block");
  const children: LayoutNode[] = [];

  const titleBlock = textBlocks.find((b) => b.textRole === "title") ?? textBlocks[0];
  const subtitleBlock = textBlocks.find((b) => b.textRole === "subtitle");

  if (titleBlock) {
    children.push(
      buildTextComponent(
        titleBlock,
        { colStart: 1, colSpan: 12, rowStart: 2, rowSpan: 5 },
        {
          variant: "title",
          fontWeight: 800,
          textAlign: "center",
          textTransform: "capitalize",
        }
      )
    );
  }

  if (subtitleBlock) {
    children.push(
      buildTextComponent(
        subtitleBlock,
        { colStart: 2, colSpan: 10, rowStart: 7, rowSpan: 4 },
        { variant: "subtitle", italic: true, textAlign: "center" }
      )
    );
  }

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildFeatureCard(
  block: HandoffBlock,
  grid: GridPlacement,
  iconPrefix: string
): LayoutNode {
  const iconName = block.iconSemantic?.name ?? "star";
  const fullText = blockTextContent(block.content);
  const label =
    typeof block.content === "object" && block.content !== null && "label" in block.content
      ? block.content.label
      : fullText.slice(0, 28);
  const body =
    typeof block.content === "object" && block.content !== null && "value" in block.content
      ? block.content.value
      : fullText.length > 28
        ? fullText.slice(28, 108).trim()
        : "";

  return {
    id: block.blockId,
    type: "card",
    grid,
    card: { variant: block.cardVariantHint ?? "outline", semantic: "feature", layout: "vertical" },
    children: [
      {
        id: `${block.blockId}-icon`,
        type: "component",
        grid: { colStart: 1, colSpan: grid.colSpan, rowStart: 1, rowSpan: 2 },
        component: {
          kind: "icon",
          icon: { prefix: iconPrefix, name: iconName },
        },
      },
      {
        id: `${block.blockId}-label`,
        type: "component",
        grid: { colStart: 1, colSpan: grid.colSpan, rowStart: 3, rowSpan: 1 },
        component: {
          kind: "text",
          role: "label",
          content: label,
          typography: { variant: "label", fontWeight: 700, textAlign: "center" },
        },
      },
      {
        id: `${block.blockId}-body`,
        type: "component",
        grid: { colStart: 1, colSpan: grid.colSpan, rowStart: 4, rowSpan: 2 },
        component: {
          kind: "text",
          role: "body",
          content: body,
          typography: { variant: "body", textAlign: "center", fontWeight: 400 },
        },
      },
    ],
  };
}

function buildFeaturesSection(
  section: HandoffSection,
  rowStart: number,
  iconPrefix: string
): LayoutNode {
  const rowSpan = section.rowSpanHint;
  const featureBlocks = (section.blocks as HandoffBlock[]).filter(
    (b) =>
      b.blockType === "feature_block" ||
      (b.iconSemantic && b.blockType !== "kpi_block")
  );
  const count = Math.min(Math.max(featureBlocks.length, 1), 4);
  const colSpan = Math.floor(12 / count);
  const children: LayoutNode[] = [];

  featureBlocks.slice(0, count).forEach((block, index) => {
    children.push(
      buildFeatureCard(
        block,
        { colStart: index * colSpan + 1, colSpan, rowStart: 2, rowSpan: rowSpan - 2 },
        iconPrefix
      )
    );
  });

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildSyllabusSection(section: HandoffSection, rowStart: number): LayoutNode {
  const rowSpan = section.rowSpanHint;
  const listBlocks = (section.blocks as HandoffBlock[]).filter(
    (b) => b.blockType === "list_item" || b.textRole === "label" || b.textRole === "body"
  );
  const count = Math.min(Math.max(listBlocks.length, 1), 6);
  const rowPerItem = Math.max(1, Math.floor((rowSpan - 1) / count));
  const children: LayoutNode[] = [];

  listBlocks.slice(0, count).forEach((block, index) => {
    const content =
      blockTextContent(block.content).trim() || `Item ${index + 1}`;
    children.push(
      buildTextComponent(
        { ...block, content },
        {
          colStart: 2,
          colSpan: 10,
          rowStart: 1 + index * rowPerItem,
          rowSpan: rowPerItem,
        },
        {
          variant: block.textRole === "body" ? "body" : "label",
          textAlign: "left",
          fontWeight: block.textRole === "label" ? 600 : 400,
        }
      )
    );
  });

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildComparisonSection(
  section: HandoffSection,
  rowStart: number,
  iconPrefix: string
): LayoutNode {
  const rowSpan = section.rowSpanHint;
  const blocks = section.blocks as HandoffBlock[];
  const left = blocks.find((b) => b.blockId.includes("left")) ?? blocks[0];
  const right = blocks.find((b) => b.blockId.includes("right")) ?? blocks[1] ?? blocks[0];
  const children: LayoutNode[] = [];

  const buildColumn = (block: HandoffBlock | undefined, colStart: number) => {
    if (!block) return;
    const title =
      block.textRole === "title"
        ? blockTextContent(block.content)
        : blockTextContent(block.content).split("\n")[0]?.slice(0, 40) ?? "Column";
    const body =
      block.textRole === "body"
        ? blockTextContent(block.content)
        : blockTextContent(block.content).slice(0, 120);

    children.push(
      buildTextComponent(
        { ...block, blockId: `${block.blockId}-title`, content: title, textRole: "title" },
        { colStart, colSpan: 6, rowStart: 2, rowSpan: 2 },
        { variant: "subtitle", fontWeight: 700, textAlign: "center" }
      ),
      buildTextComponent(
        { ...block, blockId: `${block.blockId}-body`, content: body, textRole: "body" },
        { colStart, colSpan: 6, rowStart: 4, rowSpan: rowSpan - 4 },
        { variant: "body", textAlign: "left", fontWeight: 400 }
      )
    );
    if (block.iconSemantic?.name) {
      children.unshift({
        id: `${block.blockId}-icon`,
        type: "component",
        grid: { colStart, colSpan: 6, rowStart: 1, rowSpan: 1 },
        component: {
          kind: "icon",
          icon: { prefix: iconPrefix, name: block.iconSemantic.name },
        },
      });
    }
  };

  buildColumn(left, 1);
  buildColumn(right, 7);

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildHeroSection(
  section: HandoffSection,
  rowStart: number,
  iconPrefix: string
): LayoutNode {
  const rowSpan = section.rowSpanHint;
  const blocks = section.blocks as HandoffBlock[];
  const textBlocks = blocks.filter((b) => b.blockType !== "kpi_block");
  const children: LayoutNode[] = [];

  const titleBlock = textBlocks.find((b) => b.textRole === "title") ?? textBlocks[0];
  const subtitleBlock = textBlocks.find((b) => b.textRole === "subtitle");

  if (titleBlock) {
    children.push(
      buildTextComponent(
        titleBlock,
        { colStart: 1, colSpan: 12, rowStart: 2, rowSpan: 4 },
        {
          variant: "title",
          fontWeight: 800,
          textAlign: "center",
          textTransform: "capitalize",
        }
      )
    );
  }

  if (subtitleBlock) {
    children.push(
      buildTextComponent(
        subtitleBlock,
        { colStart: 2, colSpan: 10, rowStart: 6, rowSpan: 3 },
        { variant: "subtitle", italic: true, textAlign: "center" }
      )
    );
  }

  const nested = section.nestedSections as NestedSection[] | undefined;
  const statsNested =
    nested?.find((n) => n.sectionKey === "stats" || n.id === "hero-stats") ?? nested?.[0];

  if (statsNested) {
    const statsNode = buildStatsRowSection(statsNested, iconPrefix);
    statsNode.grid = {
      colStart: 1,
      colSpan: 12,
      rowStart: Math.max(10, rowSpan - statsNested.rowSpanHint),
      rowSpan: statsNested.rowSpanHint,
    };
    statsNode.subgrid = { columns: 12, rows: statsNested.rowSpanHint };
    children.push(statsNode);
  }

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

function buildFooterSection(section: HandoffSection, rowStart: number): LayoutNode {
  const rowSpan = section.rowSpanHint;
  const footerBlocks = section.blocks as HandoffBlock[];
  const bodyBlock =
    footerBlocks.find((b) => b.textRole === "body") ?? footerBlocks[0];

  const children: LayoutNode[] = [];
  if (bodyBlock) {
    const align =
      (bodyBlock.typographyHints as { textAlign?: string } | undefined)?.textAlign ??
      "justified";
    children.push(
      buildTextComponent(
        bodyBlock,
        { colStart: 2, colSpan: 10, rowStart: Math.max(1, rowSpan - 3), rowSpan: 3 },
        { variant: "body", textAlign: align, fontWeight: 400 }
      )
    );
  }

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children,
  };
}

export function buildTopLevelSectionNode(
  section: HandoffSection,
  rowStart: number,
  iconPrefix: string
): LayoutNode {
  const pattern = section.layoutPatternId;
  if (pattern === "hero_title_subtitle") {
    return buildHeroTitleOnly(section, rowStart);
  }
  if (pattern === "features_row_icons" || section.sectionKey === "features") {
    return buildFeaturesSection(section, rowStart, iconPrefix);
  }
  if (pattern === "syllabus_list" || section.sectionKey === "syllabus") {
    return buildSyllabusSection(section, rowStart);
  }
  if (pattern === "comparison_two_column" || section.sectionKey === "comparison") {
    return buildComparisonSection(section, rowStart, iconPrefix);
  }
  if (pattern === "hero_title_subtitle_stats" || section.sectionKey === "hero") {
    const nested = section.nestedSections as NestedSection[] | undefined;
    const hasStats = nested?.some(
      (n) => n.sectionKey === "stats" || n.id === "hero-stats"
    );
    if (hasStats) {
      return buildHeroSection(section, rowStart, iconPrefix);
    }
    return buildHeroTitleOnly(section, rowStart);
  }
  if (pattern === "stats_row_cards") {
    const node = buildStatsRowSection(section, iconPrefix);
    node.grid = { colStart: 1, colSpan: 12, rowStart, rowSpan: section.rowSpanHint };
    node.subgrid = { columns: 12, rows: section.rowSpanHint };
    return node;
  }
  if (pattern === "footer_body" || section.sectionKey === "footer") {
    return buildFooterSection(section, rowStart);
  }

  const children: LayoutNode[] = [];
  let rowCursor = 1;
  for (const block of section.blocks as HandoffBlock[]) {
    if (block.blockType === "kpi_block") {
      children.push(
        buildStatCard(
          block,
          { colStart: 1, colSpan: 4, rowStart: rowCursor, rowSpan: 4 },
          iconPrefix
        )
      );
      rowCursor += 4;
    } else {
      children.push(
        buildTextComponent(
          block,
          { colStart: 1, colSpan: 12, rowStart: rowCursor, rowSpan: 3 },
          { variant: block.textRole ?? "body", textAlign: "left" }
        )
      );
      rowCursor += 3;
    }
  }

  return {
    id: section.id,
    type: "section",
    sectionKey: section.sectionKey,
    grid: { colStart: 1, colSpan: 12, rowStart, rowSpan: section.rowSpanHint },
    subgrid: { columns: 12, rows: section.rowSpanHint },
    children,
  };
}

export function orderedHandoffSections(handoff: StrategistHandoff): HandoffSection[] {
  const byId = new Map(handoff.sections.map((s) => [s.id, s]));
  const flow = [...handoff.narrativeFlow].sort((a, b) => a.order - b.order);
  const ordered: HandoffSection[] = [];
  for (const step of flow) {
    const section = byId.get(step.sectionId);
    if (section && !ordered.some((s) => s.id === section.id)) {
      ordered.push(section);
    }
  }
  for (const section of handoff.sections) {
    if (!ordered.some((s) => s.id === section.id)) {
      ordered.push(section);
    }
  }
  return ordered;
}

/**
 * Deterministic handoff → LayoutDocument (no LLM). Used as fallback and compile API.
 */
export function compileHandoffToLayoutDocument(handoff: StrategistHandoff): LayoutDocument {
  const iconPrefix = handoff.iconCollectionLock.prefix;
  const doc = createLayoutScaffold(handoff);
  let cursor = 1;

  for (const section of orderedHandoffSections(handoff)) {
    const rowStart = cursor;
    doc.root.children = doc.root.children ?? [];
    doc.root.children.push(buildTopLevelSectionNode(section, rowStart, iconPrefix));
    cursor += section.rowSpanHint;
  }

  const withDesign = attachLayoutDesignSystem(doc, handoff);
  return layoutDocumentSchema.parse(withDesign) as LayoutDocument;
}
