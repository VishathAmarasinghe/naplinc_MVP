import type { BaseMessage } from "@langchain/core/messages";
import {
  aiMessageText,
  extractBalancedJsonObject,
  messageType,
  toolMessageName,
} from "./lib/jsonRecovery";
import {
  assertNoForbiddenContentPlanKeys,
  contentPlanSchema,
} from "./schemas/contentPlan.schema";
import type { ContentPlan } from "./schemas/contentPlan.schema";

function tryParsePlanSlice(slice: string): ContentPlan | null {
  try {
    const o = JSON.parse(slice) as Record<string, unknown>;
    if (o?.contentPlan && typeof o.contentPlan === "object") {
      const inner = contentPlanSchema.safeParse(o.contentPlan);
      if (inner.success) return inner.data;
    }
    const direct = contentPlanSchema.safeParse(o);
    if (direct.success) return direct.data;
  } catch {
    /* invalid json */
  }
  return null;
}

export function tryParseContentPlanFromAssistantText(raw: string): ContentPlan | null {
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
    const direct = tryParsePlanSlice(c);
    if (direct) {
      const forbidden = assertNoForbiddenContentPlanKeys(direct);
      if (forbidden.length === 0) return direct;
    }

    const anchored = c.match(/\{\s*"schemaVersion"\s*:\s*2/);
    const start = anchored?.index ?? c.indexOf("{");
    if (start === -1) continue;
    const balanced = extractBalancedJsonObject(c, start);
    if (balanced) {
      const parsed = tryParsePlanSlice(balanced);
      if (parsed) {
        const forbidden = assertNoForbiddenContentPlanKeys(parsed);
        if (forbidden.length === 0) return parsed;
      }
    }
  }
  return null;
}

export function extractContentPlanFromMessages(
  messages: BaseMessage[]
): ContentPlan | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as BaseMessage & { name?: string };
    if (messageType(m) !== "tool") continue;
    const name = toolMessageName(m);
    if (name && name !== "finalize_content_plan") continue;

    const raw =
      typeof m.content === "string"
        ? m.content
        : JSON.stringify((m as { content: unknown }).content);

    try {
      const o = JSON.parse(raw) as {
        ok?: boolean;
        contentPlan?: ContentPlan;
      };
      if (o?.ok === true && o.contentPlan) {
        const parsed = contentPlanSchema.safeParse(o.contentPlan);
        if (parsed.success) return parsed.data;
      }
    } catch {
      /* continue */
    }
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (messageType(m) !== "ai") continue;
    const recovered = tryParseContentPlanFromAssistantText(aiMessageText(m));
    if (recovered) return recovered;
  }

  return null;
}
