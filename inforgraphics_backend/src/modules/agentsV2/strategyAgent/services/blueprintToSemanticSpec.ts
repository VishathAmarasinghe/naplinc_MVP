import type { ContentPlan, ContentPlanSection } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type {
  DesignBlueprint,
  BlueprintSection,
  VisualPattern,
} from "../../shared/contracts/designBlueprint.schema";
import { truncateBlueprintText } from "../../shared/contracts/designBlueprint.schema";
import type {
  SemanticLayoutSpec,
  SemanticSection,
} from "../../shared/contracts/semanticLayoutSpec.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import { contentToBlocksFromSection } from "./contentPlanBlocks";

const VISUAL_PATTERN_TO_LAYOUT_PATTERN: Record<VisualPattern, string> = {
  hero_statement: "hero_title_subtitle",
  stat_highlight: "hero_title_subtitle_stats",
  two_column_comparison: "comparison_two_column",
  step_by_step_vertical: "syllabus_list",
  timeline_flow: "syllabus_list",
  grid_cards: "features_row_icons",
  framework_blocks: "features_row_icons",
  grouped_catalog: "features_row_icons",
  footer_cta: "footer_body",
};

function narrativeRoleForBlueprintSection(
  section: BlueprintSection
): SemanticSection["narrativeRole"] {
  switch (section.role) {
    case "hook":
      return "hook";
    case "closing":
    case "cta":
      return "closure";
    case "proof":
    case "comparison":
    case "problem":
      return "proof";
    default:
      return "insight";
  }
}

function rowSpanFromBlueprint(
  blueprint: DesignBlueprint,
  section: BlueprintSection,
  index: number
): number {
  if (section.canvasHeightPct != null) {
    return Math.max(2, Math.round((section.canvasHeightPct / 100) * 24));
  }
  const totalPct =
    blueprint.sections.reduce((s, sec) => s + (sec.canvasHeightPct ?? 0), 0) ||
    0;
  if (totalPct > 0 && section.canvasHeightPct != null) {
    return Math.max(2, Math.round((section.canvasHeightPct / totalPct) * 24));
  }
  const count = blueprint.sections.length;
  const base = Math.floor(24 / count);
  const remainder = 24 - base * count;
  return base + (index < remainder ? 1 : 0);
}

function blocksFromComponents(
  section: BlueprintSection,
  titleFallback: string
): SemanticSection["blocks"] {
  const blocks: SemanticSection["blocks"] = [];
  const purpose = section.purpose;

  for (const comp of section.components) {
    switch (comp.type) {
      case "hero_statement":
      case "title":
        blocks.push({
          type: "text",
          role: "title",
          content: titleFallback.slice(0, 80),
          blockPurpose: purpose,
        });
        if (comp.structure.includes("support_line")) {
          blocks.push({
            type: "text",
            role: "subtitle",
            content: section.purpose.slice(0, 120),
            blockPurpose: purpose,
          });
        }
        break;
      case "kpi":
        for (let i = 0; i < Math.min(comp.count, 5); i++) {
          blocks.push({
            type: "kpi",
            value: String(i + 1),
            label: `Metric ${i + 1}`.slice(0, 28),
            iconKey: `kpi-${section.id}-${i + 1}`,
            blockPurpose: purpose,
          });
        }
        break;
      case "feature":
        for (let i = 0; i < Math.min(comp.count, 6); i++) {
          blocks.push({
            type: "feature",
            content: `${section.role} point ${i + 1}`.slice(0, 48),
            iconKey: `feature-${section.id}-${i + 1}`,
            blockPurpose: purpose,
          });
        }
        break;
      case "list":
      case "steps":
        for (let i = 0; i < Math.min(comp.count, 8); i++) {
          blocks.push({
            type: "list_item",
            content: `Step ${i + 1}: ${section.purpose}`.slice(0, 280),
            blockPurpose: purpose,
          });
        }
        break;
      case "comparison":
        blocks.push({
          type: "text",
          role: "title",
          content: "Without",
          blockPurpose: purpose,
        });
        blocks.push({
          type: "text",
          role: "title",
          content: "With",
          blockPurpose: purpose,
        });
        for (let i = 0; i < Math.min(comp.count, 3); i++) {
          blocks.push({
            type: "list_item",
            content: `Compare point ${i + 1}`.slice(0, 280),
            blockPurpose: purpose,
          });
        }
        break;
      case "footer_cta":
      case "body":
        blocks.push({
          type: "text",
          role: comp.type === "footer_cta" ? "label" : "body",
          content: section.purpose.slice(0, 200),
          blockPurpose: purpose,
        });
        break;
      default:
        break;
    }
  }

  if (blocks.length === 0) {
    blocks.push({
      type: "text",
      role: "body",
      content: section.purpose.slice(0, 200),
      blockPurpose: purpose,
    });
  }

  return blocks;
}

function buildNotesForAgent2(section: BlueprintSection): string {
  const layoutPattern =
    VISUAL_PATTERN_TO_LAYOUT_PATTERN[section.visualPattern] ??
    "hero_title_subtitle";
  const rules =
    section.layoutRules.length > 0
      ? ` layoutRules: ${section.layoutRules.join("; ")}`
      : "";
  const constraints = section.constraints.mustAvoid.length
    ? ` mustAvoid: ${section.constraints.mustAvoid.join(", ")}`
    : "";
  return [
    `visualPattern: ${section.visualPattern}`,
    `layoutPatternId: ${layoutPattern}`,
    `priority: ${section.priority}`,
    `densityTarget: ${section.densityTarget}`,
    rules,
    constraints,
  ]
    .filter(Boolean)
    .join("");
}

export type BlueprintToSemanticSpecOptions = {
  contentPlan?: ContentPlan;
  intentRoute?: IntentRoute;
  brief?: UserBrief;
};

/**
 * Deterministic bridge: Design Blueprint → SemanticLayoutSpec for layout planner / compiler.
 */
export function blueprintToSemanticSpec(
  blueprint: DesignBlueprint,
  options: BlueprintToSemanticSpecOptions = {}
): SemanticLayoutSpec {
  const { contentPlan } = options;
  const contentBySectionId = new Map<string, ContentPlanSection>();
  if (contentPlan) {
    for (const s of contentPlan.sections) {
      contentBySectionId.set(s.id, s);
    }
  }

  const orderedIds = blueprint.narrativeFlow.filter((id) =>
    blueprint.sections.some((s) => s.id === id)
  );
  for (const s of blueprint.sections) {
    if (!orderedIds.includes(s.id)) orderedIds.push(s.id);
  }

  const sections: SemanticSection[] = orderedIds
    .map((id) => blueprint.sections.find((s) => s.id === id))
    .filter((s): s is BlueprintSection => Boolean(s))
    .map((section, index) => {
      const planSection = contentBySectionId.get(section.id);
      const blocks = planSection
        ? contentToBlocksFromSection(planSection)
        : blocksFromComponents(section, blueprint.title);

      return {
        id: section.id,
        purpose: section.purpose,
        narrativeRole: narrativeRoleForBlueprintSection(section),
        rowSpanHint: rowSpanFromBlueprint(blueprint, section, index),
        blocks,
        notesForAgent2: buildNotesForAgent2(section),
      };
    });

  const designSystem = contentPlan?.designSystem;
  const route = options.intentRoute;

  return {
    version: 2,
    archetypeId: blueprint.archetypeId,
    memorySentence:
      truncateBlueprintText(
        blueprint.memorySentence ??
          blueprint.intent.coreMessage ??
          blueprint.title
      ),
    coreInsight: blueprint.intent.coreMessage,
    priorityOrder: orderedIds,
    sections: capSections(sections, 6),
    designIntent: {
      paletteCategory:
        contentPlan?.designGuidance.designDecisions.palette ??
        route?.paletteCategory ??
        "professional",
      fontCategory:
        contentPlan?.designGuidance.designDecisions.fonts ??
        route?.fontCategory ??
        "modern",
      colorPresetId:
        designSystem?.colorPresetId ?? route?.suggestedColorPresetId,
      fontComboId: designSystem?.fontComboId ?? route?.suggestedFontComboId,
      iconTheme: "material-symbols",
    },
    icons: {},
    meta: {
      canvasPreset: blueprint.budget.canvasPreset,
      routeGuidance: route?.guidance,
      chatSummary:
        blueprint.chatSummary ??
        contentPlan?.chatSummary ??
        `Blueprint: ${blueprint.title}`,
    },
  };
}

function capSections(
  sections: SemanticSection[],
  max: number
): SemanticSection[] {
  if (sections.length <= max) return sections;
  const hook = sections.find((s) => s.narrativeRole === "hook");
  const closure = sections.find((s) => s.narrativeRole === "closure");
  const middle = sections.filter(
    (s) => s.narrativeRole !== "hook" && s.narrativeRole !== "closure"
  );
  const slots = max - (hook ? 1 : 0) - (closure ? 1 : 0);
  const kept = middle.slice(0, Math.max(1, slots));
  return [hook, ...kept, closure].filter(Boolean) as SemanticSection[];
}

/** Read visual pattern from semantic section notes (set by blueprint bridge). */
export function parseVisualPatternFromNotes(
  notes?: string
): VisualPattern | undefined {
  if (!notes) return undefined;
  const m = notes.match(/visualPattern:\s*([a-z0-9_]+)/i);
  if (!m) return undefined;
  return m[1] as VisualPattern;
}

export function parseLayoutPatternIdFromNotes(notes?: string): string | undefined {
  if (!notes) return undefined;
  const m = notes.match(/layoutPatternId:\s*([a-z0-9_]+)/i);
  return m?.[1];
}
