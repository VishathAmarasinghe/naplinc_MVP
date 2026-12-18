/** Agent2 tool I/O — see docs/CONTENT_PLANNING_TOOLS_IMPLEMENTATION_SPEC.md */

import type { LinkedInPostFormatType } from "./postPlan.schema";

export type NormalizedLocator =
  | { kind: "inline_text"; text: string }
  | { kind: "stored_file"; fileId: string; mime?: string; filename?: string }
  | { kind: "url"; url: string };

export type NormalizedSourceType =
  | "notes"
  | "pdf"
  | "docx"
  | "doc"
  | "url"
  | "youtube"
  | "plain_text";

export type NormalizedSource = {
  client_ref: string;
  source_type: NormalizedSourceType;
  locator: NormalizedLocator;
};

export type SourceNormalizeInput = {
  topic?: string | null;
  goal?: string | null;
  notes: string;
  urls: string[];
  uploadedFileIds: string[];
};

export type SourceNormalizeOutput = {
  sources: NormalizedSource[];
  errors: { client_ref: string; code: string; message: string }[];
};

export type DocumentLoaderInput = {
  source_type: string;
  client_ref: string;
  locator: NormalizedLocator;
  options?: { maxChars?: number | null; fetchTimeoutMs?: number | null };
};

export type DocumentLoaderOutput =
  | {
      success: true;
      client_ref: string;
      text: string;
      metadata: {
        source_type: string;
        char_count: number;
        page_count: number | null;
        title: string | null;
        languageGuess: string | null;
        extracted_at_iso: string;
      };
      warnings: string[];
    }
  | {
      success: false;
      client_ref: string;
      code: string;
      message: string;
      metadata: Record<string, unknown>;
    };

export type SectionConfidence = "high" | "medium" | "low";

export type StructureSection = {
  section_id: string;
  title: string | null;
  start_char: number;
  end_char: number;
  confidence: SectionConfidence;
};

export type StructureExtractorInput = {
  text: string;
  metadata?: Record<string, unknown>;
  options?: { maxSections?: number | null; minSectionChars?: number | null };
};

export type StructureExtractorOutput = {
  sections: StructureSection[];
  full_text_sha256: string;
};

export type SemanticChunk = {
  chunk_id: string;
  section_id: string;
  text: string;
  start_char: number;
  end_char: number;
  approx_tokens: number;
};

export type SemanticChunkerInput = {
  text: string;
  sections: StructureSection[];
  options?: { targetTokensMin?: number; targetTokensMax?: number; overlapChars?: number };
};

export type SemanticChunkerOutput = { chunks: SemanticChunk[] };

export type ChunkScorerInput = {
  chunks: SemanticChunk[];
  text: string;
  user_context: {
    topic?: string | null;
    goal?: string | null;
    audience?: string | null;
    query?: string | null;
  };
  options?: {
    topPercent?: number;
    /**
     * `embedding_intent`: cosine similarity of chunk vs pooled user-intent text embedding (OpenAI), plus density + section boost — Content_planner_architecture Step 4.
     * `heuristic_only`: keyword overlap + density (no embedding API).
     * Default when omitted: `embedding_intent` if `executeChunkScorer` is called with `deps.embedTexts`, else `heuristic_only`.
     */
    mode?: "embedding_intent" | "heuristic_only";
    /** Max chunk texts per `embedTexts` batch (default 32). */
    embed_batch_size?: number;
    topKFallback?: number | null;
  };
};

export type ChunkScorerOutput = {
  scores: {
    chunk_id: string;
    score: number;
    signals: {
      keyword_overlap: number;
      density: number;
      section_boost: number;
      /** Cosine(user-intent, chunk) mapped to [0,1] when using `embedding_intent`. */
      embedding_similarity?: number;
    };
  }[];
  selected_chunk_ids: string[];
  selection_reason: string;
};

export type ChunkEmbeddingWriterInput = {
  plan_id: string;
  workspace_id: string;
  chunk_ids: string[];
  options?: { batch_size?: number; skip_if_version_matches?: boolean };
};

export type ChunkEmbeddingWriterOutput = {
  updated: { chunk_id: string; dim: number }[];
  skipped: { chunk_id: string; reason: string }[];
  failed: { chunk_id: string; code: string; message: string }[];
  embedding_model: string;
  embedding_version: string;
};

export type ChunkSummarizerInput = {
  chunk_id: string;
  chunk_text: string;
  instructions?: { focusBullets?: string[] };
};

export type ChunkSummarizerOutput = {
  chunk_id: string;
  summary: string;
  key_points: string[];
  model_meta?: { model: string | null; finish_reason: string | null };
};

export type SectionAggregatorInput = {
  section_id: string;
  section_title: string | null;
  chunk_summaries: { chunk_id: string; summary: string; key_points: string[] }[];
};

export type SectionAggregatorOutput = {
  section_id: string;
  title: string;
  summary: string;
  insights: string[];
  importance: number;
};

export type GlobalSynthesizerInput = {
  doc_client_ref: string;
  section_models: {
    title: string;
    summary: string;
    insights: string[];
    importance: number;
  }[];
};

export type GlobalSynthesizerOutput = {
  doc_id: string;
  global_summary: string;
  themes: string[];
  sections: { title: string; summary: string; importance: number }[];
  strategic_signals: string[];
  content_value: "low" | "medium" | "high";
};

export type KnowledgeRetrieverInput = {
  workspace_id: string;
  plan_id: string;
  query: string;
  top_k: number;
  filters?: { document_ids?: string[] };
  options?: { min_similarity?: number; include_summary?: boolean };
};

export type KnowledgeRetrieverOutput = {
  hits: {
    rank: number;
    chunk_id: string;
    document_id: string;
    similarity: number;
    distance: number;
    text: string;
    section_id: string | null;
    source_type: string | null;
    source_label: string | null;
    chunk_summary: string | null;
    metadata_preview: Record<string, unknown>;
  }[];
  query_embedding_meta: { model: string; dim: number; version: string };
  empty_reason: string | null;
};

export type DocumentOverviewInput = {
  workspace_id: string;
  plan_id: string;
  options?: {
    max_documents?: number;
    include_strategic_signals?: boolean;
    include_embedding_stats?: boolean;
  };
};

export type DocumentOverviewOutput = {
  documents: {
    document_id: string;
    asset_id: string | null;
    source_type: string;
    source_label: string | null;
    source_url: string | null;
    global_summary: string;
    themes: string[];
    content_value: "low" | "medium" | "high" | null;
    strategic_signals: string[];
    embedding_stats: { chunk_total: number; embedding_ready_chunks: number };
    section_headings: string[];
  }[];
  documents_truncated: boolean;
};

export type DeepReaderSelector =
  | { type: "section_id"; section_id: string }
  | { type: "title_contains"; substring: string; case_insensitive?: boolean };

export type DeepReaderInput = {
  workspace_id: string;
  plan_id: string;
  document_id: string;
  selector: DeepReaderSelector;
  options?: {
    max_chars?: number;
    append_chunk_summaries?: boolean;
    strict_order?: boolean;
  };
};

export type DeepReaderOutput =
  | {
      success: true;
      document_id: string;
      section_id: string | null;
      section_title: string | null;
      text: string;
      char_count: number;
      chunk_ids_ordered: string[];
      chunk_summaries: { chunk_id: string; summary: string; key_points: string[] }[];
    }
  | { success: false; document_id: string; code: string; message: string; partial?: Record<string, unknown> };

export type FormatDecisionInput = {
  workspace_id: string;
  plan_id: string;
  post_seed: {
    working_title?: string | null;
    angle?: string | null;
    pillar?: string | null;
  };
  strategy_context: {
    tone?: string | null;
    narrative_arc?: string | null;
    content_pillars?: string[];
  };
  audience?: string | null;
  options?: {
    allowed_formats?: LinkedInPostFormatType[];
    prefer_llm?: boolean;
  };
};

export type FormatDecisionOutput = {
  recommended_type: LinkedInPostFormatType;
  confidence: "high" | "medium" | "low";
  rationale: string;
  secondary_options: { type: LinkedInPostFormatType; rationale: string }[];
  hook_suggestion: string | null;
};

/** Strategy Planner Agent final artifact (`docs/Content_planner_architecture.txt` §5). */
export type StrategyPlannerOutput = {
  content_pillars: string[];
  audience_positioning: string;
  narrative_arc: string;
  tone: string;
  suggested_post_count: number;
  reasoning: string;
};

export type {
  ContentGeneratorPostItem,
  ContentGeneratorOutput,
  LinkedInPostFormatType,
  LINKEDIN_POST_FORMAT_TYPES,
} from "./postPlan.schema";
