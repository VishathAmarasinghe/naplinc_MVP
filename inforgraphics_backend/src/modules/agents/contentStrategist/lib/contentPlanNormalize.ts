import type { ContentStrategistRunContext } from "../types";

type RawRecord = Record<string, unknown>;

const VALID_INTENTS = new Set([
  "teach",
  "inform",
  "persuade",
  "compare",
  "guide",
  "analyze",
  "inspire",
]);

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max);
}

function asString(v: unknown, fallback = ""): string {
  if (typeof v === "string") return v.trim();
  if (v == null) return fallback;
  return String(v).trim();
}

function normalizeSection(raw: RawRecord, index: number): RawRecord {
  const bandRaw = asString(raw.band, "body").toLowerCase();
  const band =
    bandRaw === "header" || bandRaw === "footer" ? bandRaw : "body";

  return {
    id: asString(raw.id, `section_${index + 1}`),
    band,
    order:
      typeof raw.order === "number" && raw.order > 0
        ? Math.floor(raw.order)
        : index + 1,
    purpose: asString(raw.purpose, "Support the main message"),
    layoutIntent: asString(
      raw.layoutIntent,
      asString(raw.notesForAgent2, "Lay out content clearly for this band")
    ),
    content:
      raw.content && typeof raw.content === "object" && !Array.isArray(raw.content)
        ? (raw.content as RawRecord)
        : { text: asString(raw.content) },
    notesForDesigner: asString(raw.notesForDesigner ?? raw.notesForAgent2),
  };
}

export function normalizeContentPlanInput(
  raw: RawRecord,
  ctx: ContentStrategistRunContext
): RawRecord {
  const brief = ctx.userBrief;
  const canvasPreset =
    raw.canvasPreset === "linkedin_4_5" ? "linkedin_4_5" : "linkedin_1_1";

  const thinking = (raw.thinkingTrace as RawRecord) ?? {};
  const primaryIntent = asString(thinking.primaryIntent, "inform");
  const safeIntent = VALID_INTENTS.has(primaryIntent) ? primaryIntent : "inform";

  const designGuidanceRaw =
    (raw.designGuidance as RawRecord) ??
    (raw.compilerGuidance as RawRecord) ??
    {};

  const designDecisions =
    (designGuidanceRaw.designDecisions as RawRecord) ?? {};

  const sectionsRaw = Array.isArray(raw.sections) ? raw.sections : [];
  const sections = sectionsRaw.map((s, i) =>
    normalizeSection(s as RawRecord, i)
  );

  sections.sort((a, b) => (a.order as number) - (b.order as number));

  return {
    schemaVersion: 2,
    canvasPreset: brief?.canvasPreset ?? canvasPreset,
    title: truncate(asString(raw.title, brief?.topic ?? "Infographic"), 120),
    thinkingTrace: {
      realMessage: asString(
        thinking.realMessage,
        `Message about ${brief?.topic ?? "the topic"}`
      ),
      coreInsight: asString(
        thinking.coreInsight,
        asString(thinking.realMessage, brief?.topic ?? "Core insight")
      ),
      memorySentence: truncate(
        asString(thinking.memorySentence, brief?.topic ?? "Key takeaway"),
        120
      ),
      primaryIntent: safeIntent,
      secondaryIntent: thinking.secondaryIntent,
      assumptions: Array.isArray(thinking.assumptions)
        ? thinking.assumptions.map((a) => asString(a)).filter(Boolean)
        : undefined,
      storyStructure: thinking.storyStructure,
      cognitiveLoadNotes: asString(thinking.cognitiveLoadNotes) || undefined,
    },
    designGuidance: {
      memorySentenceRole: asString(
        designGuidanceRaw.memorySentenceRole,
        "Anchor the header title"
      ),
      eyeFlow: asString(
        designGuidanceRaw.eyeFlow,
        "Header hook, body scan top-to-bottom, footer CTA"
      ),
      density: designGuidanceRaw.density ?? "balanced",
      designDecisions: {
        palette: asString(designDecisions.palette, "Selected for topic tone"),
        fonts: asString(designDecisions.fonts, "Readable professional pairing"),
        iconCollection: asString(
          designDecisions.iconCollection,
          asString((raw.iconCollectionLock as RawRecord)?.rationale, "Consistent icon set")
        ),
        layoutStory: asString(
          designDecisions.layoutStory,
          "Multi-row body grid inside fixed canvas"
        ),
      },
    },
    designSystem: {
      colorPresetId:
        asString(
          (raw.designSystem as RawRecord)?.colorPresetId,
          ctx.selectedColorPresetId ?? undefined
        ) || "corporate-blue",
      colorPresetName:
        asString(
          (raw.designSystem as RawRecord)?.colorPresetName,
          ctx.selectedColorPresetName ?? undefined
        ) || "Corporate Blue",
      fontComboId:
        asString(
          (raw.designSystem as RawRecord)?.fontComboId,
          ctx.selectedFontComboId ?? undefined
        ) || "inter-inter",
      fontComboLabel:
        asString(
          (raw.designSystem as RawRecord)?.fontComboLabel,
          ctx.selectedFontComboLabel ?? undefined
        ) || "Inter / Inter",
      emotionRationale: asString(
        (raw.designSystem as RawRecord)?.emotionRationale,
        "Matches brief tone"
      ),
    },
    sections,
    iconCollectionLock: {
      prefix: asString(
        (raw.iconCollectionLock as RawRecord)?.prefix,
        "material-symbols"
      ),
      rationale: asString(
        (raw.iconCollectionLock as RawRecord)?.rationale,
        "Consistent icon family"
      ),
    },
    enrichmentNotes: asString(raw.enrichmentNotes) || undefined,
    chatSummary: truncate(
      asString(raw.chatSummary, "Content plan ready for design."),
      800
    ),
  };
}
