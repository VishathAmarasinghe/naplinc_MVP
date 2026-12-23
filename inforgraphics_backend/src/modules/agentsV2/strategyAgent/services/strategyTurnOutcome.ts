import type { BaseMessage } from "@langchain/core/messages";
import type { StrategyAgreementSection } from "../../shared/contracts/strategyAgreement.schema";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import type { GatheredContext } from "../session/strategySession.types";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import { executeEmitStrategyWireframe } from "../tools/emitStrategyWireframe.tool";
import type { StrategyAgentDeps } from "../strategyToolContext";

export function countUserTurns(messages: BaseMessage[]): number {
  return messages.filter((m) => m._getType() === "human").length;
}

export function contextReadyForWireframe(
  ctx: GatheredContext,
  brief: UserBrief
): boolean {
  const audience = (ctx.audience ?? brief.audience ?? "").trim();
  const goal = (ctx.goal ?? "").trim();
  return Boolean(audience && goal);
}

export function claimsStructureOnCanvas(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /\bon your canvas\b/.test(t) ||
    /\bplaced the structure\b/.test(t) ||
    /\bstructure is on\b/.test(t) ||
    /\bmatch your vision\b/.test(t)
  );
}

export function isInterviewQuestion(text: string): boolean {
  return text.trim().includes("?");
}

function layoutForBlueprintSection(
  section: DesignBlueprint["sections"][number],
  index: number,
  total: number
): StrategyAgreementSection["layout"] {
  if (section.role === "hook" || index === 0) return "heading";
  if (section.role === "closing" || index === total - 1) return "footer";
  if (
    section.visualPattern === "two_column_comparison" ||
    section.visualPattern === "comparison_split"
  ) {
    return "two_column";
  }
  if (
    section.visualPattern === "grid_cards" ||
    section.visualPattern === "grouped_catalog"
  ) {
    return "three_column";
  }
  return "full_width";
}

const STRUCTURE_TOKENS = new Set([
  "value",
  "label",
  "title",
  "cta_line",
  "bold_claim",
  "support_line",
  "left_column",
  "right_column",
  "column",
]);

function isDiscussionBullet(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (t.length < 12) return false;
  if (STRUCTURE_TOKENS.has(t)) return false;
  return true;
}

function inferSectionBullets(
  section: DesignBlueprint["sections"][number],
  brief: UserBrief,
  gatheredContext?: { audience?: string; goal?: string }
): string[] {
  const topic = brief.topic.trim();
  const audience =
    gatheredContext?.audience ?? brief.audience ?? "software engineers";

  if (section.role === "hook") {
    return [
      `${topic.slice(0, 100)}`,
      `Built for ${audience} — practical advantages and usage patterns`,
      "Evidence-led overview with metrics and workflow examples",
    ];
  }

  if (section.role === "closing") {
    return [
      "Start with one high-impact agent workflow this sprint",
      "Measure cycle time, quality, and adoption before scaling",
      "Share wins with the team to build internal momentum",
    ];
  }

  if (section.role === "comparison") {
    return [
      "Before: manual handoffs and context switching slow delivery",
      "After: agents draft, review, and test in the IDE loop",
      "Trade-off: governance and guardrails remain essential",
    ];
  }

  const fromBrief = (brief.bullets ?? []).filter(isDiscussionBullet);
  if (fromBrief.length >= 2) {
    return fromBrief.slice(0, 6);
  }

  return [
    `How ${topic.slice(0, 80)} improves daily engineering work`,
    "Concrete usage: planning, coding, testing, and deployment assist",
    "Adoption tips: start small, measure impact, iterate on prompts",
    "Risks to manage: quality, security review, and team standards",
  ].slice(0, 4);
}

function bulletsFromBlueprintSection(
  section: DesignBlueprint["sections"][number],
  brief: UserBrief,
  gatheredContext?: { audience?: string; goal?: string }
): string[] {
  const fromComponents = section.components
    .flatMap((c) => c.structure ?? [])
    .filter((s): s is string => typeof s === "string" && isDiscussionBullet(s));
  if (fromComponents.length >= 2) {
    return fromComponents.slice(0, 6);
  }
  const fromConstraints = section.constraints.mustInclude.filter(isDiscussionBullet);
  if (fromConstraints.length >= 2) {
    return fromConstraints.slice(0, 6);
  }
  return inferSectionBullets(section, brief, gatheredContext);
}

function columnsForSection(
  section: DesignBlueprint["sections"][number],
  layout: StrategyAgreementSection["layout"],
  brief: UserBrief,
  gatheredContext?: { audience?: string; goal?: string }
): StrategyAgreementSection["columns"] | undefined {
  if (layout !== "two_column" && layout !== "three_column") return undefined;

  const colCount = layout === "two_column" ? 2 : 3;
  const labels =
    section.visualPattern === "two_column_comparison"
      ? ["Without AI agents", "With AI agents"]
      : layout === "three_column"
        ? ["Plan & code", "Test & debug", "Deploy & observe"]
        : ["Workflow A", "Workflow B"];

  const allBullets = bulletsFromBlueprintSection(section, brief, gatheredContext);
  const chunk = Math.ceil(allBullets.length / colCount) || 1;

  return Array.from({ length: colCount }, (_, i) => ({
    label: labels[i] ?? `Column ${i + 1}`,
    bullets:
      allBullets.slice(i * chunk, (i + 1) * chunk).length >= 2
        ? allBullets.slice(i * chunk, (i + 1) * chunk)
        : inferSectionBullets(section, brief, gatheredContext).slice(0, 3),
  }));
}

export function blueprintToAgreementSections(
  blueprint: DesignBlueprint,
  brief: UserBrief,
  gatheredContext?: { audience?: string; goal?: string }
): StrategyAgreementSection[] {
  return blueprint.sections.map((section, index, all) => {
    const layout = layoutForBlueprintSection(section, index, all.length);
    const columns =
      layout === "two_column" || layout === "three_column"
        ? columnsForSection(section, layout, brief, gatheredContext)
        : undefined;

    return {
      id: section.id,
      title:
        section.role === "hook"
          ? brief.topic.trim().slice(0, 120)
          : section.purpose.length > 120
            ? `${section.purpose.slice(0, 117)}…`
            : section.purpose,
      bullets: bulletsFromBlueprintSection(section, brief, gatheredContext),
      layout,
      columns,
      heightPct: section.canvasHeightPct ?? Math.floor(100 / all.length),
    };
  });
}

export type EnsureWireframeResult = {
  assistantText: string;
  usedFallbackWireframe: boolean;
};

/**
 * Repair turn when the model claims a canvas wireframe without calling the tool,
 * or when interview budget is exhausted but no structure was emitted.
 */
export function ensureWireframeForTurn(params: {
  assistantText: string;
  userTurnCount: number;
  gatheredContext: GatheredContext;
  brief: UserBrief;
  route: IntentRoute;
  hadWireframeBeforeTurn: boolean;
  wireframeEmittedThisTurn: boolean;
  deps: StrategyAgentDeps;
}): EnsureWireframeResult {
  const {
    assistantText,
    userTurnCount,
    gatheredContext,
    brief,
    route,
    hadWireframeBeforeTurn,
    wireframeEmittedThisTurn,
    deps,
  } = params;

  if (wireframeEmittedThisTurn || deps.toolContext.wireframeDocument) {
    return { assistantText, usedFallbackWireframe: false };
  }

  const ready = contextReadyForWireframe(gatheredContext, brief);
  const claimed = claimsStructureOnCanvas(assistantText);
  const maxInterviewTurns = 3;
  const mustEmitStructure =
    claimed ||
    (ready && userTurnCount >= maxInterviewTurns) ||
    (ready && userTurnCount >= 2 && !isInterviewQuestion(assistantText));

  if (!mustEmitStructure) {
    if (claimed) {
      return {
        assistantText:
          "I'm preparing your structure now — you'll see it on the canvas in a moment.",
        usedFallbackWireframe: false,
      };
    }
    return { assistantText, usedFallbackWireframe: false };
  }

  if (!ready) {
    return {
      assistantText: isInterviewQuestion(assistantText)
        ? assistantText
        : "Who is the primary audience for this infographic — engineers, leaders, or a broader LinkedIn crowd?",
      usedFallbackWireframe: false,
    };
  }

  const blueprint = buildFallbackDesignBlueprint(
    {
      ...brief,
      audience: gatheredContext.audience ?? brief.audience,
    },
    route
  );
  const sections = blueprintToAgreementSections(
    blueprint,
    brief,
    gatheredContext
  );
  const title = blueprint.title;

  const result = executeEmitStrategyWireframe(
    { title, sections, chatSummary: blueprint.chatSummary },
    deps
  );

  if (!result.ok || !result.document) {
    return {
      assistantText:
        "I couldn't finalize the structure yet — tell me your target audience and I'll propose a layout.",
      usedFallbackWireframe: false,
    };
  }

  const confirmation =
    hadWireframeBeforeTurn || userTurnCount > 1
      ? "I've updated the structure on your canvas — does this match your vision?"
      : "I've placed the structure on your canvas — does this match your vision?";

  return {
    assistantText: confirmation,
    usedFallbackWireframe: true,
  };
}
