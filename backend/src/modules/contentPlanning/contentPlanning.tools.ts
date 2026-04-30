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
  const titles = items.map((x) => x.title.trim().toLowerCase());
  const unique = new Set(titles);
  const duplicateCount = Math.max(0, titles.length - unique.size);
  const missingCitationCount = items.filter(
    (x) => !x.citationChunkIds || x.citationChunkIds.length === 0
  ).length;
  const score = Math.max(0, 100 - duplicateCount * 20 - missingCitationCount * 15);
  return { score, duplicateCount, missingCitationCount };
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
        return JSON.stringify(
          enforceUniquenessTool(Array.isArray(payload.items) ? payload.items : [])
        );
      },
    }),
    enforceCitationCoverageTool: new DynamicTool({
      name: "enforceCitationCoverageTool",
      description:
        "Ensure each item has citation coverage. Input JSON: { items: PlanItemDraft[], evidence: RetrievalEvidence[] }. Output JSON: PlanItemDraft[].",
      func: async (input: string) => {
        const payload = input ? JSON.parse(input) : {};
        return JSON.stringify(
          enforceCitationCoverageTool(
            Array.isArray(payload.items) ? payload.items : [],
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
        return JSON.stringify(
          scorePlanQualityTool(Array.isArray(payload.items) ? payload.items : [])
        );
      },
    }),
  };
}
