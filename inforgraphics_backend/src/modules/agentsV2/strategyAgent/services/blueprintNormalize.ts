import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type {
  BlueprintSection,
  DesignBlueprint,
} from "../../shared/contracts/designBlueprint.schema";
import {
  blueprintApprovalSchema,
  blueprintBudgetSchema,
  blueprintComponentSchema,
  blueprintDensityTargetSchema,
  blueprintIntentSchema,
  blueprintPrioritySchema,
  blueprintSectionRoleSchema,
  truncateBlueprintText,
  visualPatternSchema,
} from "../../shared/contracts/designBlueprint.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import type { StrategyToolContext } from "../strategyToolContext";

function asRecord(v: unknown): Record<string, unknown> {
  return v != null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function asString(v: unknown, fallback: string): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

function normalizeSection(raw: unknown, index: number): BlueprintSection {
  const r = asRecord(raw);
  const id = asString(r.id, `section_${index + 1}`);
  const roleParsed = blueprintSectionRoleSchema.safeParse(r.role);
  const patternParsed = visualPatternSchema.safeParse(r.visualPattern);

  const componentsRaw = Array.isArray(r.components) ? r.components : [];
  const components = componentsRaw.length
    ? componentsRaw.map((c, i) => {
        const cr = asRecord(c);
        const typeParsed = blueprintComponentSchema.shape.type.safeParse(cr.type);
        return {
          type: typeParsed.success ? typeParsed.data : ("body" as const),
          count:
            typeof cr.count === "number" && cr.count > 0
              ? Math.floor(cr.count)
              : 1,
          structure: Array.isArray(cr.structure)
            ? cr.structure.filter((s): s is string => typeof s === "string")
            : [],
        };
      })
    : [{ type: "body" as const, count: 1, structure: ["paragraph"] }];

  const constraintsRaw = asRecord(r.constraints);
  return {
    id,
    role: roleParsed.success ? roleParsed.data : "proof",
    purpose: asString(r.purpose, `Section ${id}`).slice(0, 280),
    visualPattern: patternParsed.success ? patternParsed.data : "framework_blocks",
    priority: blueprintPrioritySchema.safeParse(r.priority).success
      ? (blueprintPrioritySchema.parse(r.priority) as BlueprintSection["priority"])
      : "medium",
    densityTarget: blueprintDensityTargetSchema.safeParse(r.densityTarget).success
      ? blueprintDensityTargetSchema.parse(r.densityTarget)
      : "medium",
    canvasHeightPct:
      typeof r.canvasHeightPct === "number" ? r.canvasHeightPct : undefined,
    components,
    layoutRules: Array.isArray(r.layoutRules)
      ? r.layoutRules.filter((x): x is string => typeof x === "string")
      : ["clear hierarchy"],
    constraints: {
      maxLines:
        typeof constraintsRaw.maxLines === "number"
          ? constraintsRaw.maxLines
          : undefined,
      maxItems:
        typeof constraintsRaw.maxItems === "number"
          ? constraintsRaw.maxItems
          : undefined,
      mustInclude: Array.isArray(constraintsRaw.mustInclude)
        ? constraintsRaw.mustInclude.filter((x): x is string => typeof x === "string")
        : [],
      mustAvoid: Array.isArray(constraintsRaw.mustAvoid)
        ? constraintsRaw.mustAvoid.filter((x): x is string => typeof x === "string")
        : ["long paragraphs"],
    },
    visualIntent:
      r.visualIntent && typeof r.visualIntent === "object"
        ? (r.visualIntent as BlueprintSection["visualIntent"])
        : undefined,
  };
}

function inferGoal(brief: UserBrief): DesignBlueprint["intent"]["goal"] {
  const tone = brief.tone?.toLowerCase() ?? "";
  if (tone.includes("viral") || tone.includes("bold")) return "viral";
  if (tone.includes("convert") || tone.includes("lead")) return "conversion";
  return "educate";
}

/**
 * Merge streamed section drafts + finalize payload into a DesignBlueprint-shaped object.
 */
export function normalizeDesignBlueprintInput(
  raw: Record<string, unknown>,
  ctx: StrategyToolContext
): Record<string, unknown> {
  const route = ctx.intentRoute;
  const brief = ctx.userBrief;
  const draftSections = Object.values(ctx.draftBlueprintSections);

  const sectionsRaw = Array.isArray(raw.sections) ? raw.sections : [];
  const mergedSections: unknown[] = [];

  const byId = new Map<string, unknown>();
  for (const d of draftSections) {
    byId.set(d.id, d);
  }
  for (const s of sectionsRaw) {
    const r = asRecord(s);
    const id = asString(r.id, "");
    if (id) byId.set(id, { ...asRecord(byId.get(id)), ...r });
  }
  for (const s of byId.values()) mergedSections.push(s);

  if (mergedSections.length === 0 && route?.sectionBlueprint?.length) {
    for (const sb of route.sectionBlueprint) {
      mergedSections.push({
        id: sb.id,
        role: sb.narrativeRole === "hook" ? "hook" : "proof",
        purpose: `Section ${sb.sectionKey}`,
        visualPattern: mapLayoutPatternToVisual(sb.layoutPatternId),
        priority: "high",
        densityTarget: "medium",
        canvasHeightPct: Math.round((sb.rowSpanHint / 24) * 100),
        components: [{ type: "body", count: 1, structure: ["paragraph"] }],
        layoutRules: ["clear hierarchy"],
      });
    }
  }

  const sections = mergedSections.map((s, i) => normalizeSection(s, i));
  const narrativeFlow = Array.isArray(raw.narrativeFlow)
    ? raw.narrativeFlow.filter((x): x is string => typeof x === "string")
  : sections.map((s) => s.id);

  const budgetRaw = asRecord(raw.budget);
  const distRaw = asRecord(budgetRaw.distribution);

  return {
    version: 1,
    title: asString(raw.title, brief.topic.slice(0, 120)),
    archetypeId: route?.archetypeId ?? raw.archetypeId ?? "announcement_stats",
    intent: {
      goal:
        blueprintIntentSchema.shape.goal.safeParse(
          asRecord(raw.intent).goal
        ).success
          ? asRecord(raw.intent).goal
          : inferGoal(brief),
      audience: asString(
        asRecord(raw.intent).audience,
        brief.audience ?? "LinkedIn professionals"
      ),
      depth:
        blueprintIntentSchema.shape.depth.safeParse(
          asRecord(raw.intent).depth
        ).success
          ? asRecord(raw.intent).depth
          : "tactical",
      style:
        blueprintIntentSchema.shape.style.safeParse(
          asRecord(raw.intent).style
        ).success
          ? asRecord(raw.intent).style
          : "minimal_clean",
      coreMessage: asString(
        raw.memorySentence ?? asRecord(raw.intent).coreMessage,
        brief.topic
      ).slice(0, 200),
    },
    narrativeFlow,
    sections,
    budget: {
      canvasPreset:
        budgetRaw.canvasPreset ??
        brief.canvasPreset ??
        "linkedin_1_1",
      distribution: {
        hook: typeof distRaw.hook === "number" ? distRaw.hook : 15,
        body: typeof distRaw.body === "number" ? distRaw.body : 70,
        cta: typeof distRaw.cta === "number" ? distRaw.cta : 15,
      },
      densityStrategy:
        blueprintBudgetSchema.shape.densityStrategy.safeParse(
          budgetRaw.densityStrategy
        ).success
          ? budgetRaw.densityStrategy
          : "balanced",
    },
    approval: {
      status: "locked",
      iterations: 0,
      userOverrides: [],
      ...asRecord(raw.approval),
    },
    memorySentence: truncateBlueprintText(
      asString(raw.memorySentence, brief.topic.slice(0, 120))
    ),
    chatSummary: asString(
      raw.chatSummary,
      `Blueprint for ${brief.topic.slice(0, 80)}`
    ).slice(0, 800),
  };
}

function mapLayoutPatternToVisual(layoutPatternId: string) {
  if (layoutPatternId.includes("comparison")) return "two_column_comparison";
  if (layoutPatternId.includes("stats")) return "stat_highlight";
  if (layoutPatternId.includes("syllabus") || layoutPatternId.includes("list"))
    return "step_by_step_vertical";
  if (layoutPatternId.includes("features")) return "grid_cards";
  if (layoutPatternId.includes("footer")) return "footer_cta";
  return "hero_statement";
}
