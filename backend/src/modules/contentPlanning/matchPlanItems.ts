/**
 * Which stored item each new row of a plan continues, or null for a new one. Posts hang on the item's id,
 * so a changed plan must keep it. Same title first; then, with `matchPosition` and the same number of rows,
 * the same position.
 */
export function matchPlanItems(
  existing: { id: string; title: string }[],
  nextTitles: string[],
  options: { matchPosition: boolean }
): (string | null)[] {
  const used = new Set<string>();
  const take = (item: { id: string } | undefined) => {
    if (!item || used.has(item.id)) return null;
    used.add(item.id);
    return item.id;
  };
  const ids = nextTitles.map((title) => take(existing.find((item) => item.title === title && !used.has(item.id))));
  if (!options.matchPosition || existing.length !== nextTitles.length) return ids;
  return ids.map((id, i) => id ?? take(existing[i]));
}
