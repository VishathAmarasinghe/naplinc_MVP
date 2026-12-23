import type { GatheredContext } from "../session/strategySession.types";
import type { z } from "zod";
import type { recordGatheredContextInputSchema } from "../tools/recordGatheredContext.tool";

type ContextInput = z.infer<typeof recordGatheredContextInputSchema>;

export function mergeGatheredContext(
  prev: GatheredContext,
  next: ContextInput
): GatheredContext {
  return {
    goal: next.goal ?? prev.goal,
    audience: next.audience ?? prev.audience,
    depth: next.depth ?? prev.depth,
    style: next.style ?? prev.style,
    assumptions: dedupeStrings([...(prev.assumptions ?? []), ...(next.assumptions ?? [])]),
    userNotes: dedupeStrings([...(prev.userNotes ?? []), ...(next.userNotes ?? [])]),
  };
}

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item.trim());
  }
  return out;
}

export function hasNewGatheredFacts(
  prev: GatheredContext,
  next: ContextInput
): boolean {
  if (next.goal && next.goal !== prev.goal) return true;
  if (next.audience && next.audience !== prev.audience) return true;
  if (next.depth && next.depth !== prev.depth) return true;
  if (next.style && next.style !== prev.style) return true;

  const prevAssumptions = new Set(
    (prev.assumptions ?? []).map((s) => s.trim().toLowerCase())
  );
  for (const item of next.assumptions ?? []) {
    const key = item.trim().toLowerCase();
    if (key && !prevAssumptions.has(key)) return true;
  }

  const prevNotes = new Set(
    (prev.userNotes ?? []).map((s) => s.trim().toLowerCase())
  );
  for (const item of next.userNotes ?? []) {
    const key = item.trim().toLowerCase();
    if (key && !prevNotes.has(key)) return true;
  }

  return false;
}
