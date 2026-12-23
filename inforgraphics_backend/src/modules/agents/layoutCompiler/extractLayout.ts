import type { BaseMessage } from "@langchain/core/messages";
import { layoutDocumentSchema } from "./schemas/layoutDocument.schema";
import type { LayoutDocument } from "./types";

function tryParseLayoutSlice(slice: string): LayoutDocument | null {
  try {
    const o = JSON.parse(slice) as Record<string, unknown>;
    if (o.layoutDocument) {
      const inner = layoutDocumentSchema.safeParse(o.layoutDocument);
      if (inner.success) return inner.data as LayoutDocument;
    }
    const direct = layoutDocumentSchema.safeParse(o);
    if (direct.success) return direct.data as LayoutDocument;
  } catch {
    return null;
  }
  return null;
}

export function tryParseLayoutFromAssistantText(raw: string): LayoutDocument | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const direct = tryParseLayoutSlice(trimmed);
  if (direct) return direct;

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    const fromFence = tryParseLayoutSlice(fenceMatch[1].trim());
    if (fromFence) return fromFence;
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return tryParseLayoutSlice(trimmed.slice(firstBrace, lastBrace + 1));
  }

  return null;
}

export function extractLayoutFromMessages(messages: BaseMessage[]): LayoutDocument | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const content = msg?.content;
    if (typeof content === "string") {
      const parsed = tryParseLayoutFromAssistantText(content);
      if (parsed) return parsed;
    }
    if (Array.isArray(content)) {
      for (const part of content) {
        if (typeof part === "string") {
          const parsed = tryParseLayoutFromAssistantText(part);
          if (parsed) return parsed;
        }
        if (part && typeof part === "object") {
          const p = part as { type?: string; text?: string };
          if (typeof p.text === "string") {
            const parsed = tryParseLayoutFromAssistantText(p.text);
            if (parsed) return parsed;
          }
        }
      }
    }

    const toolCalls = (msg as { tool_calls?: unknown[] }).tool_calls;
    if (Array.isArray(toolCalls)) {
      for (const tc of toolCalls) {
        const t = tc as { name?: string; args?: unknown };
        if (t.name === "finalize_layout_document" && t.args) {
          const args =
            typeof t.args === "string"
              ? (JSON.parse(t.args) as { layoutDocument?: unknown })
              : (t.args as { layoutDocument?: unknown });
          if (args.layoutDocument) {
            const parsed = layoutDocumentSchema.safeParse(args.layoutDocument);
            if (parsed.success) return parsed.data as LayoutDocument;
          }
        }
      }
    }
  }
  return null;
}
