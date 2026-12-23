export function unwrapToolArgs<T extends Record<string, unknown>>(raw: unknown): T {
  if (raw == null) return {} as T;
  if (typeof raw === "object" && "input" in (raw as object)) {
    const inner = (raw as { input: unknown }).input;
    if (inner && typeof inner === "object") return inner as T;
  }
  return raw as T;
}
