/**
 * Sequential Document Intelligence pipeline (no LangGraph).
 * Same steps as Content_planner_architecture: normalize → load → structure → chunk → score → summarize → sections → global.
 */
import prisma from "../../../shared/database/prisma";
import type {
  ChunkScorerOutput,
  ChunkSummarizerOutput,
  GlobalSynthesizerOutput,
  NormalizedSource,
  SectionAggregatorOutput,
  SemanticChunk,
  SourceNormalizeInput,
  StructureExtractorOutput,
} from "./contracts";
import type { Agent2Deps } from "./deps";
import { createDefaultAgent2Deps } from "./llm";
import { executeChunkScorer } from "./tools/chunkScorer.tool";
import { executeChunkSummarizer } from "./tools/chunkSummarizer.tool";
import { executeDocumentLoader } from "./tools/documentLoader.tool";
import { executeGlobalSynthesizer } from "./tools/globalSynthesizer.tool";
import { executeSemanticChunker } from "./tools/semanticChunker.tool";
import { executeSectionAggregator } from "./tools/sectionAggregator.tool";
import { executeSourceNormalize } from "./tools/sourceNormalize.tool";
import { executeStructureExtractor } from "./tools/structureExtractor.tool";

export type DiaPipelineDocument = {
  client_ref: string;
  source_type: string;
  text: string;
  structure?: StructureExtractorOutput;
  chunks?: SemanticChunk[];
  scorer?: ChunkScorerOutput;
  summariesByChunkId?: Record<string, ChunkSummarizerOutput>;
  sectionModels?: SectionAggregatorOutput[];
  globalModel?: GlobalSynthesizerOutput;
};

export type DocumentIntelligenceInput = {
  workspaceId: string;
  planId: string;
  userContext: {
    topic?: string | null;
    goal?: string | null;
    audience?: string | null;
    query?: string | null;
  };
  intake: SourceNormalizeInput;
  scorerTopPercent?: number;
};

export type DocumentIntelligenceResult = {
  workspaceId: string;
  planId: string;
  userContext: DocumentIntelligenceInput["userContext"];
  intake: SourceNormalizeInput;
  scorerTopPercent: number;
  phase: string;
  normalizedSources: NormalizedSource[];
  normalizeErrors: { client_ref: string; code: string; message: string }[];
  documents: DiaPipelineDocument[];
  errors: string[];
};

function titleForSection(st: StructureExtractorOutput, sectionId: string): string | null {
  const sec = st.sections.find((s) => s.section_id === sectionId);
  return sec?.title ?? null;
}

/**
 * Run full DIA pipeline in memory. Does not persist chunks/embeddings to Prisma (use ingestion service separately).
 */
export async function runDocumentIntelligencePipeline(
  input: DocumentIntelligenceInput,
  deps?: Agent2Deps
): Promise<DocumentIntelligenceResult> {
  const d = deps ?? createDefaultAgent2Deps();
  const scorerTopPercent = input.scorerTopPercent ?? 0.35;
  const errors: string[] = [];

  const norm = executeSourceNormalize(input.intake);
  const documents: DiaPipelineDocument[] = [];

  for (const src of norm.sources) {
    const res = await executeDocumentLoader(
      {
        source_type: src.source_type,
        client_ref: src.client_ref,
        locator: src.locator,
      },
      { prisma }
    );
    if (res.success) {
      documents.push({
        client_ref: src.client_ref,
        source_type: src.source_type,
        text: res.text,
      });
    } else {
      errors.push(`${src.client_ref}: ${res.code} ${res.message}`);
    }
  }

  if (documents.length === 0) {
    return {
      workspaceId: input.workspaceId,
      planId: input.planId,
      userContext: input.userContext,
      intake: input.intake,
      scorerTopPercent,
      phase: "failed_empty_load",
      normalizedSources: norm.sources,
      normalizeErrors: norm.errors,
      documents: [],
      errors: [...errors, "No documents loaded after normalize/load; check sources and assets."],
    };
  }

  let docs = documents.map((doc) => ({
    ...doc,
    structure: executeStructureExtractor({ text: doc.text }),
  }));

  docs = docs.map((doc) => {
    const ch = executeSemanticChunker({
      text: doc.text,
      sections: doc.structure!.sections,
    });
    return { ...doc, chunks: ch.chunks };
  });

  docs = await Promise.all(
    docs.map(async (doc) => {
      const scorer = await executeChunkScorer(
        {
          chunks: doc.chunks!,
          text: doc.text,
          user_context: input.userContext,
          options: { topPercent: scorerTopPercent, mode: "embedding_intent" },
        },
        d
      );
      return { ...doc, scorer };
    })
  );

  const llmDeps = { llm: d.llm };
  docs = await Promise.all(
    docs.map(async (doc) => {
      const selected = new Set(doc.scorer?.selected_chunk_ids ?? []);
      const summariesByChunkId: Record<string, ChunkSummarizerOutput> = {};
      for (const ch of doc.chunks ?? []) {
        if (!selected.has(ch.chunk_id)) continue;
        summariesByChunkId[ch.chunk_id] = await executeChunkSummarizer(
          { chunk_id: ch.chunk_id, chunk_text: ch.text },
          llmDeps
        );
      }
      return { ...doc, summariesByChunkId };
    })
  );

  docs = await Promise.all(
    docs.map(async (doc) => {
      const selected = new Set(doc.scorer?.selected_chunk_ids ?? []);
      const bySection = new Map<string, SemanticChunk[]>();
      for (const ch of doc.chunks ?? []) {
        if (!selected.has(ch.chunk_id)) continue;
        const list = bySection.get(ch.section_id) ?? [];
        list.push(ch);
        bySection.set(ch.section_id, list);
      }
      const sectionModels: SectionAggregatorOutput[] = [];
      const st = doc.structure!;
      const sums = doc.summariesByChunkId ?? {};
      for (const [sectionId, chunkList] of bySection) {
        const chunk_summaries = chunkList.map((ch) => {
          const s = sums[ch.chunk_id];
          return {
            chunk_id: ch.chunk_id,
            summary: s?.summary ?? "",
            key_points: s?.key_points ?? [],
          };
        });
        sectionModels.push(
          await executeSectionAggregator(
            {
              section_id: sectionId,
              section_title: titleForSection(st, sectionId),
              chunk_summaries,
            },
            llmDeps
          )
        );
      }
      return { ...doc, sectionModels };
    })
  );

  docs = await Promise.all(
    docs.map(async (doc) => {
      const section_models =
        doc.sectionModels?.map((s) => ({
          title: s.title,
          summary: s.summary,
          insights: s.insights,
          importance: s.importance,
        })) ?? [];
      const globalModel = await executeGlobalSynthesizer(
        { doc_client_ref: doc.client_ref, section_models },
        llmDeps
      );
      return { ...doc, globalModel };
    })
  );

  return {
    workspaceId: input.workspaceId,
    planId: input.planId,
    userContext: input.userContext,
    intake: input.intake,
    scorerTopPercent,
    phase: "complete",
    normalizedSources: norm.sources,
    normalizeErrors: norm.errors,
    documents: docs,
    errors,
  };
}
