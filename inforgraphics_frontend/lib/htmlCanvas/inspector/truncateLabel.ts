const DEFAULT_MAX = 15;

/** Short preview for inspector header — first N characters only. */
export function truncateLabel(text: string, max = DEFAULT_MAX): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}…`;
}
