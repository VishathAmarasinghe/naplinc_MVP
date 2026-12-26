import { LINKEDIN_TEXT_EDITORIAL_CONTEXT } from './postGeneration.knowledgeContext';
import { chatJson, chatJsonStream } from './postGeneration.llm';
import {
  getPostTemplateWriterAddendum,
  isPostTemplateId,
} from './postGeneration.postTemplates';
import type { NormalizedTextPostIntake, PostBrief, WriterOutput } from './postGeneration.types';

const WRITER_SYSTEM = `You are an expert LinkedIn copywriter. Output a single JSON object only (no markdown).
${LINKEDIN_TEXT_EDITORIAL_CONTEXT}

You must write the final LinkedIn post as plain text (no markdown headings, no HTML). Use line breaks between short paragraphs for feed skimmability.

Required JSON keys:
- post_text: string (the full post body; aim within LinkedIn-friendly length; stay under 2800 characters unless the brief explicitly needs more)
- hook_line: string (first line or first sentence of the post)
- cta_line: string (the main closing CTA sentence)
- variants: optional string[] (0–2 alternate openings or full alternate drafts; may be empty array)

Hard rules:
- Follow the brief structure_plan and tone_execution closely.
- Obey mustInclude / mustAvoid from the intake when provided (short literal phrases only).
- When sourceContext is provided, use it for facts and examples; never paste long excerpts into post_text.
- Obey emojiPolicy: none → zero emojis; minimal → at most 1 emoji in the whole post; normal → light tasteful use.
- Obey hashtagPolicy: none → no hashtags in post_text; few → at most 5 hashtags total, placed sensibly (often end); normal → still avoid spammy stacks.
- Never invent statistics, named clients, or regulatory claims not implied by the user topic.
`;

function buildWriterUser(intake: NormalizedTextPostIntake, brief: PostBrief): string {
  return `NORMALIZED_INTAKE:\n${JSON.stringify(intake, null, 2)}\n\nBRIEF:\n${JSON.stringify(brief, null, 2)}`;
}

/**
 * Best-effort decode of the `post_text` string value from an incomplete JSON object
 * returned by the model stream (so the UI can show the post as it is generated).
 */
export function extractPartialPostTextFromStreamingJson(raw: string): string {
  const key = '"post_text"';
  const keyIdx = raw.indexOf(key);
  if (keyIdx === -1) return '';

  let i = keyIdx + key.length;
  while (i < raw.length && /\s/.test(raw[i]!)) i += 1;
  if (raw[i] !== ':') return '';
  i += 1;
  while (i < raw.length && /\s/.test(raw[i]!)) i += 1;
  if (raw[i] !== '"') return '';
  i += 1;

  let out = '';
  while (i < raw.length) {
    const c = raw[i]!;
    if (c === '"') break;
    if (c === '\\') {
      if (i + 1 >= raw.length) break;
      const n = raw[i + 1]!;
      if (n === 'n') {
        out += '\n';
        i += 2;
        continue;
      }
      if (n === 'r') {
        out += '\r';
        i += 2;
        continue;
      }
      if (n === 't') {
        out += '\t';
        i += 2;
        continue;
      }
      if (n === 'u' && i + 5 < raw.length) {
        const hex = raw.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
          continue;
        }
      }
      if (n === '\\' || n === '"') {
        out += n;
        i += 2;
        continue;
      }
      out += c;
      i += 1;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

function coerceWriterOutput(data: unknown): WriterOutput {
  if (!data || typeof data !== 'object') {
    throw new Error('Writer agent returned invalid JSON');
  }
  const o = data as Record<string, unknown>;
  const postText = typeof o.post_text === 'string' ? o.post_text.trim() : '';
  if (!postText) {
    throw new Error('Writer agent returned empty post_text');
  }
  let variants: string[] | undefined;
  if (Array.isArray(o.variants)) {
    const v = o.variants.filter((x) => typeof x === 'string').map((x) => String(x).trim()).filter(Boolean);
    variants = v.length ? v.slice(0, 2) : undefined;
  }
  return {
    post_text: postText,
    hook_line: typeof o.hook_line === 'string' ? o.hook_line.trim() : postText.split('\n')[0]?.trim() || postText,
    cta_line: typeof o.cta_line === 'string' ? o.cta_line.trim() : postText,
    variants,
  };
}

function writerSystemForIntake(intake: NormalizedTextPostIntake): string {
  const templateId = intake.templateId ?? '';
  const templateAddendum = isPostTemplateId(templateId) ? getPostTemplateWriterAddendum(templateId) : '';
  return `${WRITER_SYSTEM}${templateAddendum}`;
}

export async function runWriterAgent(intake: NormalizedTextPostIntake, brief: PostBrief): Promise<WriterOutput> {
  const user = buildWriterUser(intake, brief);
  const raw = await chatJson({
    step: 'post_writer',
    system: writerSystemForIntake(intake),
    user,
  });
  return coerceWriterOutput(raw);
}

export async function runWriterAgentStreaming(
  intake: NormalizedTextPostIntake,
  brief: PostBrief,
  onPostTextPreview: (preview: string) => void
): Promise<WriterOutput> {
  const user = buildWriterUser(intake, brief);
  let lastSent = '';
  const raw = await chatJsonStream({
    step: 'post_writer',
    system: writerSystemForIntake(intake),
    user,
    onChunk: (accumulated) => {
      const preview = extractPartialPostTextFromStreamingJson(accumulated);
      if (preview !== lastSent) {
        lastSent = preview;
        onPostTextPreview(preview);
      }
    },
  });
  return coerceWriterOutput(raw);
}
