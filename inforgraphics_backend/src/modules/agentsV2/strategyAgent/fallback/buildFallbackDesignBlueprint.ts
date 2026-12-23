import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import { designBlueprintSchema } from "../../shared/contracts/designBlueprint.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";

function titleFromBrief(brief: UserBrief): string {
  const topic = brief.topic.trim();
  return topic.length > 120 ? `${topic.slice(0, 117)}...` : topic;
}

/**
 * Deterministic Design Blueprint when LLM / content strategist is unavailable.
 */
export function buildFallbackDesignBlueprint(
  brief: UserBrief,
  route: IntentRoute
): DesignBlueprint {
  const title = titleFromBrief(brief);
  const bullets = brief.bullets ?? [];
  const archetype = route.archetypeId;

  const opening: DesignBlueprint["sections"][number] = {
    id: "opening",
    role: "hook",
    purpose: "Capture attention with the core message",
    visualPattern:
      archetype === "announcement_stats" ? "stat_highlight" : "hero_statement",
    priority: "critical",
    densityTarget: "low",
    canvasHeightPct: 10,
    components:
      archetype === "announcement_stats"
        ? [{ type: "kpi", count: 3, structure: ["value", "label"] }]
        : [
            {
              type: "hero_statement",
              count: 1,
              structure: ["bold_claim", "support_line"],
            },
          ],
    layoutRules: ["center aligned", "max 2 lines headline"],
    constraints: {
      maxLines: 3,
      mustInclude: [],
      mustAvoid: ["long paragraphs"],
    },
    visualIntent: { focus: "single_point", readingFlow: "top_down" },
  };

  let proof: DesignBlueprint["sections"][number];
  if (archetype === "feature_list") {
    const n = Math.max(bullets.length, 3);
    proof = {
      id: "feature-highlights",
      role: "proof",
      purpose: "Highlight key benefits",
      visualPattern: "grid_cards",
      priority: "high",
      densityTarget: "high",
      canvasHeightPct: 55,
      components: [{ type: "feature", count: Math.min(n, 6), structure: ["title"] }],
      layoutRules: ["equal card widths", "icon per feature"],
      constraints: { mustAvoid: ["duplicate meaning"], mustInclude: [] },
    };
  } else if (archetype === "syllabus_breakdown") {
    const n = Math.max(bullets.length, 4);
    proof = {
      id: "topic-breakdown",
      role: "proof",
      purpose: "Structured breakdown of topics",
      visualPattern: "step_by_step_vertical",
      priority: "high",
      densityTarget: "controlled_high",
      canvasHeightPct: 55,
      components: [{ type: "steps", count: Math.min(n, 8), structure: ["title"] }],
      layoutRules: ["single column", "numbered steps"],
      constraints: { mustAvoid: [], mustInclude: [] },
    };
  } else if (archetype === "comparison_split") {
    proof = {
      id: "side-by-side",
      role: "comparison",
      purpose: "Contrast two sides of the story",
      visualPattern: "two_column_comparison",
      priority: "high",
      densityTarget: "medium",
      canvasHeightPct: 55,
      components: [
        {
          type: "comparison",
          count: 3,
          structure: ["left_column", "right_column"],
        },
      ],
      layoutRules: ["equal column width", "center divider"],
      constraints: { maxItems: 3, mustAvoid: [], mustInclude: [] },
    };
  } else {
    proof = {
      id: "data-proof",
      role: "proof",
      purpose: "Supporting proof points",
      visualPattern: "grid_cards",
      priority: "high",
      densityTarget: "medium",
      canvasHeightPct: 55,
      components: [
        {
          type: "feature",
          count: Math.max(Math.min(bullets.length, 3), 2),
          structure: ["title"],
        },
      ],
      layoutRules: ["clear hierarchy"],
      constraints: { mustAvoid: [], mustInclude: [] },
    };
  }

  const closing: DesignBlueprint["sections"][number] = {
    id: "closing",
    role: "closing",
    purpose: "Close with a memorable takeaway",
    visualPattern: "footer_cta",
    priority: "medium",
    densityTarget: "low",
    canvasHeightPct: 10,
    components: [{ type: "footer_cta", count: 1, structure: ["cta_line"] }],
    layoutRules: ["full width", "single primary CTA"],
    constraints: { mustAvoid: [], mustInclude: [] },
  };

  const blueprint: DesignBlueprint = {
    version: 1,
    title,
    archetypeId: archetype,
    intent: {
      goal: "educate",
      audience: brief.audience?.trim() || "LinkedIn professionals",
      depth: bullets.length >= 4 ? "tactical" : "overview",
      style: "minimal_clean",
      coreMessage: brief.topic.slice(0, 200),
    },
    narrativeFlow: [opening.id, proof.id, closing.id],
    sections: [opening, proof, closing],
    budget: {
      canvasPreset: brief.canvasPreset ?? "linkedin_1_1",
      distribution: { hook: 15, body: 70, cta: 15 },
      densityStrategy: "balanced",
    },
    approval: {
      status: "locked",
      iterations: 0,
      userOverrides: ["deterministic_fallback"],
    },
    memorySentence: title,
    chatSummary: `Fallback blueprint (${route.archetypeLabel}) for "${title}".`,
  };

  return designBlueprintSchema.parse(blueprint);
}
