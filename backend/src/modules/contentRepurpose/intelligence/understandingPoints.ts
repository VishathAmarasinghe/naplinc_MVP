import type { UnderstandingPoint } from "../contentRepurpose.types";

export function normalizeUnderstandingPoint(input: unknown): UnderstandingPoint {
  if (input && typeof input === "object" && !Array.isArray(input)) {
    const o = input as Record<string, unknown>;
    const topic = String(o.topic ?? o.title ?? "").trim();
    const description = String(o.description ?? o.summary ?? "").trim();
    if (topic) return { topic, description };
  }
  if (typeof input === "string") {
    const s = input.trim();
    if (!s) return { topic: "", description: "" };
    const colon = s.indexOf(":");
    if (colon > 0 && colon < 120) {
      return {
        topic: s.slice(0, colon).trim(),
        description: s.slice(colon + 1).trim(),
      };
    }
    const dot = s.indexOf(". ");
    if (dot > 10 && dot < 140) {
      return {
        topic: s.slice(0, dot).trim(),
        description: s.slice(dot + 2).trim(),
      };
    }
    return { topic: s, description: "" };
  }
  return { topic: "", description: "" };
}

export function normalizeUnderstandingPoints(input: unknown): UnderstandingPoint[] {
  if (!Array.isArray(input)) return [];
  return input
    .map(normalizeUnderstandingPoint)
    .filter((p) => p.topic.length > 0);
}

export function dedupeUnderstandingPoints(
  items: UnderstandingPoint[],
  max: number
): UnderstandingPoint[] {
  const seen = new Set<string>();
  const out: UnderstandingPoint[] = [];
  for (const raw of items) {
    const p = normalizeUnderstandingPoint(raw);
    if (!p.topic) continue;
    const key = p.topic.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

export function formatPointForBrief(point: UnderstandingPoint): string {
  if (point.description) return `${point.topic}: ${point.description}`;
  return point.topic;
}
