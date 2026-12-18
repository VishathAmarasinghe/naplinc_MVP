import { AIMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";

export function messageType(m: BaseMessage): string {
  return typeof (m as { _getType?: () => string })._getType === "function"
    ? (m as { _getType: () => string })._getType()
    : "";
}

/** Flatten AIMessage content to plain text for JSON recovery. */
export function aiMessageText(m: BaseMessage): string {
  if (!AIMessage.isInstance(m)) return "";
  const c = m.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c
      .map((block: unknown) => {
        if (typeof block === "string") return block;
        if (
          block &&
          typeof block === "object" &&
          "type" in block &&
          (block as { type: string }).type === "text" &&
          "text" in block
        ) {
          return String((block as { text: string }).text);
        }
        return "";
      })
      .join("");
  }
  return "";
}

/**
 * Extract a balanced JSON object substring starting at `start` (must be '{').
 * Respects string escapes so nested braces inside strings do not break parsing.
 */
export function extractBalancedJsonObject(s: string, start: number): string | null {
  if (start < 0 || start >= s.length || s[start] !== "{") return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }
    if (ch === "\"") {
      inString = true;
      continue;
    }
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}
