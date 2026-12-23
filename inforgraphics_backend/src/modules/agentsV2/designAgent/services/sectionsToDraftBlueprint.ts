import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import {
  designBlueprintSchema,
  truncateBlueprintText,
} from "../../shared/contracts/designBlueprint.schema";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { StrategyAgreementSection } from "../../shared/contracts/strategyAgreement.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import { buildFallbackDesignBlueprint } from "../../strategyAgent/fallback/buildFallbackDesignBlueprint";

function layoutToVisualPattern(
  layout: StrategyAgreementSection["layout"]
): DesignBlueprint["sections"][number]["visualPattern"] {
  switch (layout) {
    case "heading":
      return "hero_statement";
    case "two_column":
      return "two_column_comparison";
    case "three_column":
      return "grid_cards";
    case "footer":
      return "footer_cta";
    default:
      return "framework_blocks";
  }
}

function layoutToRole(
  layout: StrategyAgreementSection["layout"],
  index: number,
  total: number
): DesignBlueprint["sections"][number]["role"] {
  if (layout === "heading" || index === 0) return "hook";
  if (layout === "footer" || index === total - 1) return "closing";
  if (layout === "two_column") return "comparison";
  return "proof";
}

function bulletsToPurpose(section: StrategyAgreementSection): string {
  const all = section.columns?.length
    ? section.columns.flatMap((c) => c.bullets ?? [])
    : section.bullets;
  const preview = all.slice(0, 2).join("; ");
  return preview.length > 240 ? `${preview.slice(0, 237)}…` : preview || section.title;
}

/**
 * Deterministic bridge: wireframe sections → draft DesignBlueprint when Agent 1
 * did not emit blueprint drafts before approval.
 */
export function sectionsToDraftBlueprint(
  sections: StrategyAgreementSection[],
  brief: UserBrief,
  route: IntentRoute
): DesignBlueprint {
  const fallback = buildFallbackDesignBlueprint(brief, route);
  if (!sections.length) return fallback;

  const heightTotal = sections.reduce(
    (sum, s) => sum + (s.heightPct ?? Math.floor(100 / sections.length)),
    0
  );

  const blueprintSections: DesignBlueprint["sections"] = sections.map(
    (section, index) => {
      const heightPct = Math.round(
        ((section.heightPct ?? Math.floor(100 / sections.length)) /
          Math.max(heightTotal, 1)) *
          100
      );

      return {
        id: section.id,
        role: layoutToRole(section.layout, index, sections.length),
        purpose: bulletsToPurpose(section),
        visualPattern: layoutToVisualPattern(section.layout),
        priority: index === 0 ? "critical" : index === sections.length - 1 ? "medium" : "high",
        densityTarget: section.layout === "heading" ? "low" : "medium",
        canvasHeightPct: Math.max(8, Math.min(40, heightPct)),
        components: [
          {
            type: section.layout === "heading" ? "hero_statement" : "list",
            count: 1,
            structure: section.bullets.slice(0, 6),
          },
        ],
        layoutRules: [
          section.layout === "two_column"
            ? "two column grid"
            : section.layout === "three_column"
              ? "three column grid"
              : "full width row",
        ],
        constraints: {
          mustInclude: section.bullets.slice(0, 4),
          mustAvoid: [],
        },
        visualIntent: {
          focus: "single_point",
          readingFlow: "top_down",
        },
      };
    }
  );

  const title =
    sections.find((s) => s.layout === "heading")?.title ??
    brief.topic.trim().slice(0, 120);

  const draft: DesignBlueprint = {
    ...fallback,
    title,
    sections: blueprintSections,
    narrativeFlow: sections.map((s) => s.id),
    memorySentence: truncateBlueprintText(`Educational infographic: ${title}`),
    approval: {
      status: "draft",
      iterations: 0,
      userOverrides: [],
    },
  };

  return designBlueprintSchema.parse(draft);
}
