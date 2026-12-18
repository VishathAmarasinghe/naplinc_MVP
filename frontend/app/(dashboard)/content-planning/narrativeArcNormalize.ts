/**
 * API may return `narrative_arc` as a JSON string, e.g.
 * `"{\"phase_1\":\"awareness — …\",...}"` instead of a parsed object.
 * Unwrap so UI can treat it as `{ phase_1: string, ... }`.
 */
export function normalizeNarrativeArcValue(raw: unknown, depth = 0): unknown {
  if (raw == null || depth > 5) return raw;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'number' || typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return raw;

  const t = raw.trim();
  if (!t) return raw;

  const looksJson = (t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'));
  if (!looksJson) return raw;

  try {
    const parsed = JSON.parse(t) as unknown;
    if (typeof parsed === 'string') {
      return normalizeNarrativeArcValue(parsed, depth + 1);
    }
    return parsed;
  } catch {
    return raw;
  }
}

/** Returns a shallow clone of `strategy` with `narrative_arc` normalized when it was a JSON string. */
export function normalizeStrategyNarrativeArc(strategy: Record<string, unknown>): Record<string, unknown> {
  const arc = strategy.narrative_arc;
  const normalized = normalizeNarrativeArcValue(arc);
  if (normalized === arc) return strategy;
  return { ...strategy, narrative_arc: normalized };
}
