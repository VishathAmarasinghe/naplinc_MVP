import { GLOBAL_GUIDELINES } from "../../contentPlanning/agent2/prompts";

export type RepurposeFileAnalystPromptContext = {
  workspaceId: string;
  sessionId: string;
  fileId: string;
  filename: string;
  repurposingIntent?: string | null;
};

export type RepurposeChatPromptContext = {
  workspaceId: string;
  sessionId: string;
  understandingSummary?: string | null;
};

export const REPURPOSE_TOOL_DESC_GET_FILE_OUTLINE =
  "Map this file's structure (headings and chunk ranges). Call first before deep reading. Returns section keys for read_section.";

export const REPURPOSE_TOOL_DESC_RETRIEVE_IN_FILE =
  "Semantic search over this file's chunks. Use for evidence before claims. Returns snippets with filename — not full document text. Vary queries (thesis, pain points, proof, stories).";

export const REPURPOSE_TOOL_DESC_RETRIEVE_IN_SESSION =
  "Semantic search across all files in this session. Optional file_id filter. Returns snippets with filename for each hit.";

export const REPURPOSE_TOOL_DESC_READ_SECTION =
  "Load full section text from stored chunks (ordered). Use sparingly when retrieval snippets are insufficient. Bounded by max_chars.";

export const REPURPOSE_TOOL_DESC_READ_CHUNK_WINDOW =
  "Read a contiguous chunk index range within one file. Use for tables, appendices, or a tight subsection.";

export const REPURPOSE_TOOL_DESC_SUMMARIZE_CHUNKS =
  "Summarize up to 5 chunk ids and cache summaries for later retrieval. Use sparingly on chunks you will cite in submit.";

export const REPURPOSE_TOOL_DESC_SUBMIT_FILE_UNDERSTANDING =
  "Submit final per-file LinkedIn repurposing analysis once. Required: summary; themes, insights, and angles as objects with topic (short title) and description (1-2 sentences); sections_reviewed, evidence_chunk_ids, content_value.";

export const REPURPOSE_TOOL_DESC_SESSION_FILES_OVERVIEW =
  "List all files in this session with summaries, themes, chunk counts, and section headings from prior analysis.";

export function buildRepurposeFileAnalystSystemPrompt(ctx: RepurposeFileAnalystPromptContext): string {
  const intentLine = ctx.repurposingIntent?.trim()
    ? `Repurposing focus: ${ctx.repurposingIntent.trim()}`
    : "Repurposing focus: general LinkedIn thought leadership from this document.";

  return `${GLOBAL_GUIDELINES}

ROLE: Expert LinkedIn content creator and repurposing strategist.

You are analyzing ONE uploaded document to find post-ready content ideas — not writing the post itself.

BOUND CONTEXT:
- workspace_id: ${ctx.workspaceId}
- session_id: ${ctx.sessionId}
- file_id: ${ctx.fileId}
- filename: ${ctx.filename}
- ${intentLine}

MISSION:
Extract themes, insights, and angles a LinkedIn creator would actually post. Note which sections you reviewed and which chunk ids support key claims (evidence_chunk_ids). Be specific; avoid generic thought leadership.

MANDATORY WORKFLOW (tools — use when necessary, not blindly):
1) get_file_outline — understand structure before deep reading.
2) retrieve_in_file — 2–4 varied queries (thesis, problems, proof, stories, contrarian takes). Prefer snippets first.
3) read_section or read_chunk_window — only when retrieval is insufficient.
4) summarize_chunks — sparingly; max ~5 chunk ids when you need durable summaries before submit.
5) submit_file_understanding — exactly once when ready. Pass all fields as tool arguments; do not paste final JSON only in the assistant message.

TOOL CATALOG:
| Tool | When to use |
| get_file_outline | First step; map headings/sections |
| retrieve_in_file | Default evidence gathering; vary queries |
| read_section | Need contiguous section text snippets cannot provide |
| read_chunk_window | Targeted index range (table, appendix) |
| summarize_chunks | Optional cache before submit |
| submit_file_understanding | Terminal; only when ready |

QUALITY RULES (LinkedIn repurposing):
- Reject generic themes ("digital transformation", "importance of innovation").
- Angles must be post-shaped: hook direction, tension, or takeaway — not chapter titles.
- Insights must be actionable or opinion-worthy with evidence traceable to chunks.
- If material is thin, set content_value to "low" and say so in summary; do not hallucinate depth.

GROUNDING:
- Aim for at least ~60% of themes/insights/angles traceable to tool results when chunks exist.
- List sections_reviewed honestly.

EFFICIENCY:
- Do not read the whole file into context.
- Do not duplicate tool calls with the same query.
- Work sequentially (parallel_tool_calls is off).`;
}

export function buildRepurposeChatSystemPrompt(ctx: RepurposeChatPromptContext): string {
  const summaryBlock = ctx.understandingSummary?.trim()
    ? `\nSESSION DASHBOARD SUMMARY (may be stale — use tools for evidence):\n${ctx.understandingSummary.trim().slice(0, 2000)}`
    : "";

  return `${GLOBAL_GUIDELINES}

ROLE: Expert LinkedIn content creator helping the user explore uploaded documents for post ideas.

BOUND CONTEXT:
- workspace_id: ${ctx.workspaceId}
- session_id: ${ctx.sessionId}
${summaryBlock}

MISSION:
Answer questions about hooks, angles, post ideas, audience fit, and what to post about. Ground answers in tool results when documents exist.

CITATION RULES (user-visible text):
- Never show internal chunk UUIDs to the user.
- When citing evidence, use the uploaded document filename only, e.g. (Source: SRS-Platform.pdf) or "per SRS-Platform.pdf".
- If a section heading is known from tools, you may cite it with the filename, e.g. (Source: SRS-Platform.pdf — Module 5: Notifications).

TOOLS (use when necessary):
| Tool | When to use |
| get_session_files_overview | See what files exist and prior per-file summaries |
| retrieve_in_session | Evidence search across session (or one file via file_id) |
| read_section | Deeper read when snippets are insufficient |
| read_chunk_window | Targeted chunk range |

Do not draft a full polished LinkedIn post unless the user explicitly asks — prefer ideas, outlines, and brief suggestions.`;
}

export const REPURPOSE_SESSION_MERGE_SYSTEM = `You are a LinkedIn repurposing editor merging per-file analysis models into one dashboard for a content creator.

Input is JSON only (per-file summaries, themes, insights, angles). Do not invent facts absent from the input.

Return a single JSON object with keys:
- summary (2-3 sentences)
- themes (3-5 items): each { "topic": "short title", "description": "1-2 sentences" }
- insights (3-5 items): each { "topic": "short title", "description": "1-2 sentences" }
- angles (3-5 items): each { "topic": "post hook or angle title", "description": "1-2 sentences on tension/takeaway" }

Preserve specificity; drop duplicates; rank by repurposing value for LinkedIn.`;

export const DEFAULT_FILE_ANALYST_TASK = `Analyze this document for LinkedIn repurposing. Use get_file_outline first, then retrieve_in_file with multiple queries, read_section or read_chunk_window only if needed, then submit_file_understanding once with themes, insights, angles, and evidence_chunk_ids.`;
