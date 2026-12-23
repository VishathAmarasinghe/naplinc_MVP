import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import type {
  StrategyAgreementSection,
  StrategyWireframeDocument,
} from "../../shared/contracts/strategyAgreement.schema";
import type { GatheredContext } from "../../strategyAgent/session/strategySession.types";

const CANVAS_PX: Record<string, { width: number; height: number }> = {
  linkedin_1_1: { width: 1080, height: 1080 },
  linkedin_4_5: { width: 1080, height: 1350 },
};

export type DesignHandoff = {
  projectSummary: string;
  brief: UserBrief;
  gatheredContext: GatheredContext;
  agreementSections: StrategyAgreementSection[];
  wireframeDocument: StrategyWireframeDocument;
  blueprint: DesignBlueprint;
  semanticSpec: SemanticLayoutSpec;
  canvas: {
    preset: UserBrief["canvasPreset"];
    widthPx: number;
    heightPx: number;
  };
};

/**
 * Strip positional prefixes ("Left:", "Right:", "Left: ", "Right: ", etc.)
 * that Agent 1 adds to column labels for wireframe orientation.
 * These are spatial identifiers — not content headings to render in the design.
 */
function cleanColumnLabel(label: string | undefined): string | undefined {
  if (!label) return label;
  return label.replace(/^(left|right|center|col\s*\d+)\s*[:\-–]?\s*/i, "").trim() || undefined;
}

function sectionContentSummary(sections: StrategyAgreementSection[]): string {
  return sections
    .map((s) => {
      const bullets = s.columns?.length
        ? s.columns
            .map((c) => {
              const label = cleanColumnLabel(c.label);
              return `${label ? `${label}: ` : ""}${(c.bullets ?? []).join("; ")}`;
            })
            .join(" | ")
        : s.bullets.join("; ");
      return `- **${s.title}** (${s.layout}): ${bullets}`;
    })
    .join("\n");
}

export function buildProjectSummary(input: {
  brief: UserBrief;
  gatheredContext: GatheredContext;
  blueprint: DesignBlueprint;
  agreementSections: StrategyAgreementSection[];
}): string {
  const { brief, gatheredContext, blueprint, agreementSections } = input;
  const parts: string[] = [];

  parts.push(
    `This infographic covers "${brief.topic}" for ${gatheredContext.audience ?? brief.audience ?? "a professional audience"}.`
  );

  if (gatheredContext.goal ?? blueprint.intent.goal) {
    parts.push(
      `Goal: ${gatheredContext.goal ?? blueprint.intent.goal}.`
    );
  }

  if (blueprint.memorySentence) {
    parts.push(blueprint.memorySentence);
  }

  if (blueprint.intent.coreMessage) {
    parts.push(`Core message: ${blueprint.intent.coreMessage}`);
  }

  if (blueprint.narrativeFlow.length) {
    parts.push(
      `Narrative flow: ${blueprint.narrativeFlow.join(" → ")}.`
    );
  }

  parts.push("");
  parts.push("Section content to include:");
  parts.push(sectionContentSummary(agreementSections));

  return parts.join("\n");
}

/**
 * Strip positional column labels from sections before passing to Agent 2.
 * "Left: Planning", "Right: Testing" → "Planning", "Testing"
 * Prevents the model from rendering wireframe orientation identifiers as content headings.
 */
function cleanSections(sections: StrategyAgreementSection[]): StrategyAgreementSection[] {
  return sections.map((s) => ({
    ...s,
    columns: s.columns?.map((c) => ({
      ...c,
      label: cleanColumnLabel(c.label),
    })),
  }));
}

export function buildDesignHandoff(input: {
  brief: UserBrief;
  gatheredContext: GatheredContext;
  agreementSections: StrategyAgreementSection[];
  wireframeDocument: StrategyWireframeDocument;
  blueprint: DesignBlueprint;
  semanticSpec: SemanticLayoutSpec;
}): DesignHandoff {
  const preset = input.brief.canvasPreset ?? "linkedin_1_1";
  const size = CANVAS_PX[preset] ?? CANVAS_PX.linkedin_1_1;
  const cleanedSections = cleanSections(input.agreementSections);

  return {
    projectSummary: buildProjectSummary({
      brief: input.brief,
      gatheredContext: input.gatheredContext,
      blueprint: input.blueprint,
      agreementSections: cleanedSections,
    }),
    brief: input.brief,
    gatheredContext: input.gatheredContext,
    agreementSections: cleanedSections,
    wireframeDocument: input.wireframeDocument,
    blueprint: input.blueprint,
    semanticSpec: input.semanticSpec,
    canvas: {
      preset,
      widthPx: size.width,
      heightPx: size.height,
    },
  };
}
