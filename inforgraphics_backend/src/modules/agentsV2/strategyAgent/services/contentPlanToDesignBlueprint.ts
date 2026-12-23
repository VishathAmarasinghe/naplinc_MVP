import type { ContentPlan, ContentPlanSection } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type {
  BlueprintSection,
  DesignBlueprint,
  VisualPattern,
} from "../../shared/contracts/designBlueprint.schema";
import { designBlueprintSchema } from "../../shared/contracts/designBlueprint.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import { detectStoryArchetype } from "../../../agents/contentStrategist/lib/briefRouter";

function inferGoal(
  plan: ContentPlan,
  brief: UserBrief
): DesignBlueprint["intent"]["goal"] {
  const intent = plan.thinkingTrace.primaryIntent;
  if (intent === "persuade") return "conversion";
  if (intent === "inspire") return "viral";
  if (brief.tone?.toLowerCase().includes("viral")) return "viral";
  return "educate";
}

function inferDepth(plan: ContentPlan): DesignBlueprint["intent"]["depth"] {
  const bodyCount = plan.sections.filter((s) => s.band === "body").length;
  if (bodyCount >= 4) return "deep";
  if (bodyCount >= 2) return "tactical";
  return "overview";
}

function inferStyle(plan: ContentPlan): DesignBlueprint["intent"]["style"] {
  const density = plan.designGuidance.density;
  if (density === "dense") return "dense_information_rich";
  if (density === "airy") return "minimal_clean";
  return "minimal_clean";
}

function inferSectionRole(section: ContentPlanSection): BlueprintSection["role"] {
  if (section.band === "header") return "hook";
  if (section.band === "footer") return "closing";
  const intent = section.layoutIntent.toLowerCase();
  if (intent.includes("compar") || intent.includes("vs") || intent.includes("column")) {
    return "comparison";
  }
  if (intent.includes("step") || intent.includes("process") || intent.includes("how")) {
    return "process";
  }
  if (intent.includes("timeline") || intent.includes("journey")) return "process";
  if (intent.includes("catalog") || intent.includes("library") || intent.includes("grid")) {
    return "catalog";
  }
  if (intent.includes("stat") || intent.includes("kpi") || intent.includes("metric")) {
    return "proof";
  }
  return "proof";
}

function inferVisualPattern(
  section: ContentPlanSection,
  archetypeId: DesignBlueprint["archetypeId"]
): VisualPattern {
  const intent = section.layoutIntent.toLowerCase();
  const c = section.content;

  if (section.band === "footer") return "footer_cta";
  if (section.band === "header") {
    if (Array.isArray(c.stats) && c.stats.length > 0) return "stat_highlight";
    return "hero_statement";
  }

  if (
    intent.includes("two column") ||
    intent.includes("comparison") ||
    intent.includes("vs") ||
    (c.leftColumn && c.rightColumn)
  ) {
    return "two_column_comparison";
  }

  if (
    intent.includes("step") ||
    intent.includes("numbered") ||
    intent.includes("process")
  ) {
    return "step_by_step_vertical";
  }

  if (intent.includes("timeline")) return "timeline_flow";

  if (
    intent.includes("catalog") ||
    intent.includes("workstream") ||
    intent.includes("grouped")
  ) {
    return "grouped_catalog";
  }

  if (Array.isArray(c.stats) && c.stats.length > 0) return "stat_highlight";

  if (archetypeId === "comparison_split") return "two_column_comparison";
  if (archetypeId === "syllabus_breakdown") return "step_by_step_vertical";
  if (archetypeId === "feature_list") return "grid_cards";

  if (Array.isArray(c.items) && c.items.length >= 4) return "grouped_catalog";
  if (Array.isArray(c.items) && c.items.length >= 1) return "grid_cards";

  return "framework_blocks";
}

function inferPriority(
  section: ContentPlanSection
): BlueprintSection["priority"] {
  if (section.band === "header") return "critical";
  if (section.band === "footer") return "medium";
  return "high";
}

function inferDensity(
  section: ContentPlanSection
): BlueprintSection["densityTarget"] {
  const itemCount = Array.isArray(section.content.items)
    ? section.content.items.length
    : 0;
  if (section.band === "header" || section.band === "footer") return "low";
  if (itemCount >= 6) return "controlled_high";
  if (itemCount >= 3) return "high";
  return "medium";
}

function inferComponents(
  section: ContentPlanSection,
  pattern: VisualPattern
): BlueprintSection["components"] {
  const c = section.content;

  switch (pattern) {
    case "hero_statement":
      return [
        { type: "hero_statement", count: 1, structure: ["bold_claim", "support_line"] },
      ];
    case "stat_highlight": {
      const n = Array.isArray(c.stats) ? Math.min(c.stats.length, 5) : 3;
      return [{ type: "kpi", count: Math.max(n, 2), structure: ["value", "label"] }];
    }
    case "two_column_comparison": {
      const leftItems =
        c.leftColumn && typeof c.leftColumn === "object"
          ? (c.leftColumn as { items?: unknown[] }).items?.length ?? 3
          : 3;
      const rightItems =
        c.rightColumn && typeof c.rightColumn === "object"
          ? (c.rightColumn as { items?: unknown[] }).items?.length ?? 3
          : 3;
      return [
        {
          type: "comparison",
          count: Math.max(leftItems, rightItems, 2),
          structure: ["left_column", "right_column"],
        },
      ];
    }
    case "step_by_step_vertical":
    case "timeline_flow": {
      const steps = Array.isArray(c.items)
        ? c.items.length
        : Array.isArray(c.paragraphs)
          ? c.paragraphs.length
          : 4;
      return [
        {
          type: "steps",
          count: Math.min(Math.max(steps, 3), 8),
          structure: ["title", "description"],
        },
      ];
    }
    case "grouped_catalog":
    case "grid_cards":
    case "framework_blocks": {
      const n = Array.isArray(c.items) ? c.items.length : 3;
      return [
        {
          type: pattern === "grouped_catalog" ? "grid" : "feature",
          count: Math.min(Math.max(n, 2), 12),
          structure: ["title", "description"],
        },
      ];
    }
    case "footer_cta":
      return [
        { type: "footer_cta", count: 1, structure: ["headline", "cta_line"] },
      ];
    default:
      return [{ type: "body", count: 1, structure: ["paragraph"] }];
  }
}

function defaultLayoutRules(
  pattern: VisualPattern
): string[] {
  switch (pattern) {
    case "two_column_comparison":
      return ["equal column width", "max 3 bullets per side", "center divider"];
    case "step_by_step_vertical":
      return ["single column", "numbered steps", "fixed step spacing"];
    case "hero_statement":
      return ["center aligned", "max 2 lines headline"];
    case "grouped_catalog":
      return ["equal column heights", "cards vertically stacked"];
    case "footer_cta":
      return ["full width", "single primary CTA"];
    default:
      return ["clear hierarchy", "no long paragraphs"];
  }
}

function canvasHeightPctForSection(
  section: ContentPlanSection,
  bodyCount: number
): number {
  if (section.band === "header") return 12;
  if (section.band === "footer") return 10;
  const bodyShare = 78;
  return Math.max(8, Math.floor(bodyShare / Math.max(bodyCount, 1)));
}

function sectionRoleToBand(role: BlueprintSection["role"]): "hook" | "body" | "cta" {
  if (role === "hook") return "hook";
  if (role === "closing" || role === "cta") return "cta";
  return "body";
}

/**
 * Convert ContentPlan → structured Design Blueprint (information architecture layer).
 */
export function contentPlanToDesignBlueprint(
  plan: ContentPlan,
  brief: UserBrief,
  intentRoute?: IntentRoute | null
): DesignBlueprint {
  const archetypeId =
    intentRoute?.archetypeId ?? detectStoryArchetype(brief);
  const ordered = [...plan.sections].sort((a, b) => a.order - b.order);
  const bodyCount = ordered.filter((s) => s.band === "body").length;

  const sections: BlueprintSection[] = ordered.map((section) => {
    const visualPattern = inferVisualPattern(section, archetypeId);
    return {
      id: section.id,
      role: inferSectionRole(section),
      purpose: section.purpose,
      visualPattern,
      priority: inferPriority(section),
      densityTarget: inferDensity(section),
      canvasHeightPct: canvasHeightPctForSection(section, bodyCount),
      components: inferComponents(section, visualPattern),
      layoutRules: defaultLayoutRules(visualPattern),
      constraints: {
        maxLines: section.band === "header" ? 3 : undefined,
        maxItems: visualPattern === "two_column_comparison" ? 3 : undefined,
        mustInclude: [],
        mustAvoid: ["long paragraphs", "multi-idea sentences"],
      },
      visualIntent: {
        focus:
          section.band === "header"
            ? "single_point"
            : visualPattern === "two_column_comparison"
              ? "split"
              : "hierarchical",
        readingFlow: "top_down",
      },
    };
  });

  let hookPct = 0;
  let bodyPct = 0;
  let ctaPct = 0;
  for (const s of sections) {
    const pct = s.canvasHeightPct ?? 10;
    const band = sectionRoleToBand(s.role);
    if (band === "hook") hookPct += pct;
    else if (band === "cta") ctaPct += pct;
    else bodyPct += pct;
  }

  const blueprint: DesignBlueprint = {
    version: 1,
    title: plan.title,
    archetypeId,
    intent: {
      goal: inferGoal(plan, brief),
      audience: brief.audience?.trim() || "LinkedIn professionals",
      depth: inferDepth(plan),
      style: inferStyle(plan),
      coreMessage: plan.thinkingTrace.memorySentence,
    },
    narrativeFlow: sections.map((s) => s.id),
    sections,
    budget: {
      canvasPreset: plan.canvasPreset,
      distribution: {
        hook: hookPct || 15,
        body: bodyPct || 70,
        cta: ctaPct || 15,
      },
      densityStrategy:
        bodyPct > hookPct + ctaPct ? "bottom_heavy" : "balanced",
    },
    approval: {
      status: "locked",
      iterations: 0,
      userOverrides: [],
    },
    memorySentence: plan.thinkingTrace.memorySentence,
    chatSummary: plan.chatSummary,
  };

  return designBlueprintSchema.parse(blueprint);
}
