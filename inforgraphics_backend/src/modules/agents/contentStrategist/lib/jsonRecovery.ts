import type { BaseMessage } from "@langchain/core/messages";

export function messageType(m: BaseMessage): string {
  const t = (m as { _getType?: () => string })._getType?.();
  if (t) return t;
  return (m as { type?: string }).type ?? "unknown";
}

export function aiMessageText(m: BaseMessage): string {
  const content = (m as { content: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text: string }).text);
        }
        return "";
      })
      .join("");
  }
  return JSON.stringify(content ?? "");
}

export function extractBalancedJsonObject(text: string, startIndex: number): string | null {
  if (startIndex < 0 || startIndex >= text.length || text[startIndex] !== "{") {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(startIndex, i + 1);
    }
  }
  return null;
}

export function toolMessageName(m: BaseMessage & { name?: string }): string | undefined {
  if (typeof m.name === "string" && m.name) return m.name;
  const ak = (m as { additional_kwargs?: { name?: string } }).additional_kwargs;
  return typeof ak?.name === "string" ? ak.name : undefined;
}
