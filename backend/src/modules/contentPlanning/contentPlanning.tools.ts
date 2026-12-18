import type { PlanItemDraft } from "./contentPlanning.agents";
import { DynamicTool } from "@langchain/core/tools";

type RetrievalEvidence = {
  chunkId: string;
  documentId: string;
  score: number;
  sourceLabel: string | null;
  sourceType: string | null;
  textPreview: string;
};

export type PlannerFinalArtifact = {
  requestedPostCount: number;
  contentPillarsBreakdown: Array<{ pillar: string; whyItMatters?: string; evidenceRefs?: string[] }>;
  primaryPosts: Array<{
    sequence: number;
    title: string;
    contentType: "TEXT" | "CAROUSEL" | "QUESTION";
    topic: string;
    coverage: { whatToCover: string[] };
    hookOptions: string[];
    citationChunkIds: string[];
  }>;
  qualityNotes: string[];
};

export function buildEvidenceDigestTool(evidence: RetrievalEvidence[]): string {
  return evidence
    .slice(0, 10)
    .map(
      (e, i) =>
        `${i + 1}. [${e.chunkId}] score=${e.score.toFixed(3)} source=${
          e.sourceLabel ?? "unknown"
        } text="${e.textPreview.replace(/\s+/g, " ").slice(0, 140)}"`
    )
    .join("\n");
}

export function enforceCitationCoverageTool(
  items: PlanItemDraft[],
  evidence: RetrievalEvidence[]
): PlanItemDraft[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("enforceCitationCoverageTool requires a non-empty items array");
  }
  const fallback = evidence[0]?.chunkId;
  return items.map((item) => {
    const citations = item.citationChunkIds.filter(Boolean);
    if (citations.length > 0) return item;
    return {
      ...item,
      citationChunkIds: fallback ? [fallback] : [],
    };
  });
}

export function enforceUniquenessTool(items: PlanItemDraft[]): PlanItemDraft[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("enforceUniquenessTool requires a non-empty items array");
  }
  const seen = new Set<string>();
  return items.map((item) => {
    const key = item.title.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      return item;
    }
    return {
      ...item,
      title: `${item.title} (${item.sequence})`,
    };
  });
}

export function scorePlanQualityTool(items: PlanItemDraft[]): {
  score: number;
  duplicateCount: number;
  missingCitationCount: number;
} {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("scorePlanQualityTool requires a non-empty items array");
  }
  const titles = items.map((x) => x.title.trim().toLowerCase());
  const unique = new Set(titles);
  const duplicateCount = Math.max(0, titles.length - unique.size);
  const missingCitationCount = items.filter(
    (x) => !x.citationChunkIds || x.citationChunkIds.length === 0
  ).length;
  const score = Math.max(0, 100 - duplicateCount * 20 - missingCitationCount * 15);
  return { score, duplicateCount, missingCitationCount };
}

function normalizeType(value: unknown): "TEXT" | "CAROUSEL" | "QUESTION" {
  const v = typeof value === "string" ? value.toUpperCase() : "TEXT";
  if (v === "CAROUSEL" || v === "QUESTION") return v;
  return "TEXT";
}

export function finalizePlanFallbackTool(input: {
  targetCount: number;
  topic: string;
  qualityNotes?: string[];
  draftedItems: PlanItemDraft[];
  evidence: RetrievalEvidence[];
}): PlannerFinalArtifact {
  const fallbackChunkIds = input.evidence.map((e) => e.chunkId).filter(Boolean).slice(0, 8);
  const baseItems =
    input.draftedItems.length > 0
      ? input.draftedItems
      : Array.from({ length: Math.max(1, input.targetCount) }).map((_, idx) => ({
          sequence: idx + 1,
          title: `Post ${idx + 1}: ${input.topic || "LinkedIn angle"}`,
          type: "TEXT" as const,
          description: "Evidence-grounded angle with tactical, practical takeaways.",
          rationale: "Fallback generation due to planner non-convergence.",
          citationChunkIds: fallbackChunkIds.length ? [fallbackChunkIds[idx % fallbackChunkIds.length]] : [],
        }));
  const primaryPosts = baseItems.slice(0, Math.max(1, input.targetCount)).map((item, idx) => ({
    sequence: idx + 1,
    title: item.title.slice(0, 240),
    contentType: normalizeType(item.type),
    topic: item.description.slice(0, 320) || input.topic || `Post ${idx + 1}`,
    coverage: {
      whatToCover: [item.description, item.rationale].filter(Boolean).slice(0, 4),
    },
    hookOptions: [item.rationale].filter(Boolean).slice(0, 3),
    citationChunkIds:
      item.citationChunkIds && item.citationChunkIds.length > 0
        ? item.citationChunkIds.slice(0, 12)
        : fallbackChunkIds.slice(0, 3),
  }));

  return {
    requestedPostCount: Math.max(1, input.targetCount),
    contentPillarsBreakdown: [
      {
        pillar: input.topic || "Core theme",
        whyItMatters: "Preserves run completion with evidence-backed baseline directions.",
        evidenceRefs: fallbackChunkIds.slice(0, 4),
      },
    ],
    primaryPosts,
    qualityNotes: [
      "fallback_finalization_used",
      ...(input.qualityNotes ?? []).slice(0, 5),
    ],
  };
}

export function createCorePlanningToolRegistry() {
  return {
    buildEvidenceDigestTool: new DynamicTool({
      name: "buildEvidenceDigestTool",
      description:
        "Build concise evidence digest. Input JSON: { evidence: RetrievalEvidence[] }. Output: string digest.",
      func: async (input: string) => {
        const payload = input ? JSON.parse(input) : {};
        return buildEvidenceDigestTool(
          Array.isArray(payload.evidence) ? payload.evidence : []
        );
      },
    }),
    enforceUniquenessTool: new DynamicTool({
      name: "enforceUniquenessTool",
      description:
        "Enforce unique item titles. Input JSON: { items: PlanItemDraft[] }. Output JSON: PlanItemDraft[].",
      func: async (input: string) => {
        const payload = input ? JSON.parse(input) : {};
        const items = Array.isArray(payload.items) ? payload.items : [];
        if (items.length === 0) {
          return JSON.stringify({
            error: "items_required",
            message:
              "Provide at least one draft post in items (from your plan) before running quality tools.",
          });
        }
        return JSON.stringify(enforceUniquenessTool(items as PlanItemDraft[]));
      },
    }),
    enforceCitationCoverageTool: new DynamicTool({
      name: "enforceCitationCoverageTool",
      description:
        "Ensure each item has citation coverage. Input JSON: { items: PlanItemDraft[], evidence: RetrievalEvidence[] }. Output JSON: PlanItemDraft[].",
      func: async (input: string) => {
        const payload = input ? JSON.parse(input) : {};
        const items = Array.isArray(payload.items) ? payload.items : [];
        if (items.length === 0) {
          return JSON.stringify({
            error: "items_required",
            message:
              "Provide at least one draft post in items before running citation enforcement.",
          });
        }
        return JSON.stringify(
          enforceCitationCoverageTool(
            items as PlanItemDraft[],
            Array.isArray(payload.evidence) ? payload.evidence : []
          )
        );
      },
    }),
    scorePlanQualityTool: new DynamicTool({
      name: "scorePlanQualityTool",
      description:
        "Score plan quality. Input JSON: { items: PlanItemDraft[] }. Output JSON: { score, duplicateCount, missingCitationCount }.",
      func: async (input: string) => {
        const payload = input ? JSON.parse(input) : {};
        const items = Array.isArray(payload.items) ? payload.items : [];
        if (items.length === 0) {
          return JSON.stringify({
            error: "items_required",
            message: "Provide at least one draft post in items before scoring quality.",
          });
        }
        return JSON.stringify(scorePlanQualityTool(items as PlanItemDraft[]));
      },
    }),
    finalizePlanFallbackTool: new DynamicTool({
      name: "finalizePlanFallbackTool",
      description:
        "Build deterministic schema-valid final planning artifact. Input JSON: { targetCount, topic, qualityNotes?, draftedItems?, evidence? }. Output JSON: PlannerFinalArtifact.",
      func: async (input: string) => {
        const payload = input ? JSON.parse(input) : {};
        return JSON.stringify(
          finalizePlanFallbackTool({
            targetCount: Math.max(1, Number(payload.targetCount || 1)),
            topic: String(payload.topic || ""),
            qualityNotes: Array.isArray(payload.qualityNotes)
              ? payload.qualityNotes.map((x: unknown) => String(x))
              : [],
            draftedItems: Array.isArray(payload.draftedItems) ? payload.draftedItems : [],
            evidence: Array.isArray(payload.evidence) ? payload.evidence : [],
          })
        );
      },
    }),
  };
}
