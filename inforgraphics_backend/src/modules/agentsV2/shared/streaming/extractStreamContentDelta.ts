export type StreamContentDelta = {
  text: string;
  reasoning: string;
};

type ContentBlockLike = {
  type?: string;
  text?: string;
  reasoning?: string;
  thinking?: string;
  summary?: Array<{ type?: string; text?: string }>;
};

function appendBlockParts(
  block: unknown,
  parts: { text: string; reasoning: string }
): void {
  if (typeof block === "string") {
    parts.text += block;
    return;
  }
  if (!block || typeof block !== "object") return;

  const o = block as ContentBlockLike;
  if (o.type === "reasoning") {
    if (typeof o.reasoning === "string") {
      parts.reasoning += o.reasoning;
    }
    if (Array.isArray(o.summary)) {
      for (const item of o.summary) {
        if (typeof item?.text === "string") {
          parts.reasoning += item.text;
        }
      }
    }
    return;
  }
  if (o.type === "thinking" && typeof o.thinking === "string") {
    parts.reasoning += o.thinking;
    return;
  }
  if (o.type === "text" && typeof o.text === "string") {
    parts.text += o.text;
    return;
  }
  if (typeof o.text === "string") {
    parts.text += o.text;
  }
}

/**
 * Split streaming AIMessageChunk content into user-visible text vs model reasoning.
 * Supports LangChain contentBlocks, content arrays, and provider kwargs fallbacks.
 */
export function extractStreamContentDelta(chunk: unknown): StreamContentDelta {
  const parts = { text: "", reasoning: "" };
  if (chunk == null) return parts;

  const anyCh = chunk as {
    text?: string;
    content?: unknown;
    contentBlocks?: unknown[];
    additional_kwargs?: {
      reasoning_content?: string;
      reasoning?: string;
    };
  };

  if (Array.isArray(anyCh.contentBlocks)) {
    for (const block of anyCh.contentBlocks) {
      appendBlockParts(block, parts);
    }
    if (parts.text || parts.reasoning) return parts;
  }

  const content = anyCh.content;
  if (Array.isArray(content)) {
    for (const block of content) {
      appendBlockParts(block, parts);
    }
    if (parts.text || parts.reasoning) return parts;
  }

  if (typeof anyCh.text === "string") {
    parts.text += anyCh.text;
  } else if (typeof content === "string") {
    parts.text += content;
  }

  const kwargs = anyCh.additional_kwargs;
  if (kwargs && typeof kwargs.reasoning_content === "string") {
    parts.reasoning += kwargs.reasoning_content;
  }
  if (kwargs && typeof kwargs.reasoning === "string") {
    parts.reasoning += kwargs.reasoning;
  }

  return parts;
}

/** @deprecated Use extractStreamContentDelta — text-only extraction for legacy callers. */
export function extractChunkText(chunk: unknown): string {
  return extractStreamContentDelta(chunk).text;
}
