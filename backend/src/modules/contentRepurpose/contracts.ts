/** Content repurpose tool I/O — one type pair per tool in ./tools/*.tool.ts */

export type RepurposeKnowledgeHit = {
  rank: number;
  chunk_id: string;
  file_id: string;
  filename: string;
  chunk_index: number;
  similarity: number;
  distance: number;
  text: string;
  section_key: string | null;
  chunk_summary: string | null;
  metadata_preview: Record<string, unknown>;
};

export type RepurposeKnowledgeRetrieverInput = {
  workspace_id: string;
  session_id: string;
  query: string;
  top_k?: number;
  file_id?: string;
  options?: {
    min_similarity?: number;
    include_summary?: boolean;
    max_text_chars?: number;
  };
};

export type RepurposeKnowledgeRetrieverOutput = {
  hits: RepurposeKnowledgeHit[];
  query_embedding_meta: {
    model: string;
    dim: number;
    version: string;
  };
  empty_reason: string | null;
};

export type FileOutlineInput = {
  workspace_id: string;
  session_id: string;
  file_id: string;
  options?: { rebuild?: boolean };
};

export type FileOutlineOutput = {
  success: boolean;
  file_id: string;
  filename: string;
  sections: {
    heading_path: string[];
    section_key: string;
    chunk_index_from: number;
    chunk_index_to: number;
    chunk_count: number;
  }[];
  chunk_total: number;
};

export type RepurposeDeepReaderSelector =
  | { type: "section_key"; section_key: string }
  | { type: "title_contains"; substring: string; case_insensitive?: boolean };

export type RepurposeDeepReaderInput = {
  workspace_id: string;
  session_id: string;
  file_id: string;
  selector: RepurposeDeepReaderSelector;
  options?: { max_chars?: number; append_chunk_summaries?: boolean };
};

export type RepurposeDeepReaderOutput =
  | {
      success: true;
      file_id: string;
      section_key: string | null;
      section_title: string | null;
      text: string;
      char_count: number;
      chunk_ids_ordered: string[];
      chunk_summaries: { chunk_id: string; summary: string; key_points: string[] }[];
    }
  | {
      success: false;
      file_id: string;
      code: string;
      message: string;
      partial?: Record<string, unknown>;
    };

export type RepurposeChunkWindowReaderInput = {
  workspace_id: string;
  session_id: string;
  file_id: string;
  chunk_index_from: number;
  chunk_index_to: number;
  options?: { max_chars?: number };
};

export type RepurposeChunkWindowReaderOutput =
  | {
      success: true;
      file_id: string;
      text: string;
      char_count: number;
      chunk_ids_ordered: string[];
      truncated: boolean;
    }
  | {
      success: false;
      file_id: string;
      code: string;
      message: string;
    };

export type RepurposeChunkSummarizerInput = {
  workspace_id: string;
  session_id: string;
  file_id: string;
  chunk_ids: string[];
  options?: { focus_bullets?: string[] };
};

export type RepurposeChunkSummarizerOutput = {
  summarized: {
    chunk_id: string;
    summary: string;
    key_points: string[];
  }[];
  errors: { chunk_id: string; message: string }[];
};

export type SessionFilesOverviewInput = {
  workspace_id: string;
  session_id: string;
  options?: { max_files?: number };
};

export type SessionFilesOverviewOutput = {
  files: {
    file_id: string;
    filename: string;
    parse_status: string;
    chunk_total: number;
    summary: string;
    themes: string[];
    content_value: string | null;
    section_headings: string[];
  }[];
  truncated: boolean;
};
