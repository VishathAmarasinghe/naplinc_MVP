import type { BaseMessage } from "@langchain/core/messages";
import {
  aiMessageText,
  extractBalancedJsonObject,
  messageType,
  toolMessageName,
} from "./lib/jsonRecovery";
import {
  assertNoForbiddenLayoutKeys,
  strategistHandoffSchema,
} from "./schemas/strategistHandoff.schema";
import type { StrategistHandoff } from "./types";

function tryParseHandoffSlice(slice: string): StrategistHandoff | null {
  try {
    const o = JSON.parse(slice) as Record<string, unknown>;
    if (o?.handoff && typeof o.handoff === "object") {
      const inner = strategistHandoffSchema.safeParse(o.handoff);
      if (inner.success) return inner.data;
    }
    const direct = strategistHandoffSchema.safeParse(o);
    if (direct.success) return direct.data;
  } catch {
    /* invalid json */
  }
  return null;
}

/** Recover handoff JSON from assistant text if the model skipped the finalize tool. */
export function tryParseHandoffFromAssistantText(raw: string): StrategistHandoff | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  candidates.push(
    trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim()
  );

  for (const c of candidates) {
    if (!c) continue;
    const direct = tryParseHandoffSlice(c);
    if (direct) {
      const forbidden = assertNoForbiddenLayoutKeys(direct);
      if (forbidden.length === 0) return direct;
    }

    const anchored = c.match(/\{\s*"schemaVersion"\s*:\s*1/);
    const start = anchored?.index ?? c.indexOf("{");
    if (start === -1) continue;
    const balanced = extractBalancedJsonObject(c, start);
    if (balanced) {
      const parsed = tryParseHandoffSlice(balanced);
      if (parsed) {
        const forbidden = assertNoForbiddenLayoutKeys(parsed);
        if (forbidden.length === 0) return parsed;
      }
    }
  }
  return null;
}

/** Reads legacy finalize_strategist_handoff tool output from agent message history. */
export function extractHandoffFromMessages(
  messages: BaseMessage[]
): StrategistHandoff | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as BaseMessage & { name?: string };
    if (messageType(m) !== "tool") continue;
    const name = toolMessageName(m);
    if (name && name !== "finalize_strategist_handoff") continue;

    const raw =
      typeof m.content === "string"
        ? m.content
        : JSON.stringify((m as { content: unknown }).content);

    try {
      const o = JSON.parse(raw) as {
        ok?: boolean;
        handoff?: StrategistHandoff;
        errors?: string[];
      };
      if (o?.ok === true && o.handoff) {
        const parsed = strategistHandoffSchema.safeParse(o.handoff);
        if (parsed.success) return parsed.data;
      }
    } catch {
      /* continue */
    }
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (messageType(m) !== "ai") continue;
    const recovered = tryParseHandoffFromAssistantText(aiMessageText(m));
    if (recovered) return recovered;
  }

  return null;
}
