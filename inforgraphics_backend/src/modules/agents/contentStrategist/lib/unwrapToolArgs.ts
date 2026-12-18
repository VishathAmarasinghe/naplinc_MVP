/**
 * LangChain agents sometimes nest tool args as `{ input: "<json string>" }` or `{ input: { ... } }`.
 */
export function unwrapToolArgs<T extends Record<string, unknown>>(args: unknown): T {
  if (args === null || typeof args !== "object") {
    return (args ?? {}) as T;
  }

  const record = args as Record<string, unknown>;
  if (!("input" in record)) {
    return record as T;
  }

  const inner = record.input;
  if (typeof inner === "string") {
    const trimmed = inner.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return JSON.parse(trimmed) as T;
      } catch {
        return record as T;
      }
    }
    return record as T;
  }

  if (inner !== null && typeof inner === "object" && !Array.isArray(inner)) {
    return inner as T;
  }

  return record as T;
}
