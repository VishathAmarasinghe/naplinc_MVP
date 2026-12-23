import type {
  FilterFootersInput,
  FilterFootersResult,
  FooterCatalogEntry,
  FooterClosureIntent,
} from "./types";

const INTENT_TAGS: Record<FooterClosureIntent, string[]> = {
  takeaway: ["takeaway", "minimal", "body", "quiet"],
  conversion: ["cta", "conversion", "pill", "hook"],
  follow: ["follow", "creator", "newsletter", "engagement"],
  proof: ["proof", "metric", "case-study"],
  attribution: ["source", "credit", "attribution"],
  disclaimer: ["disclaimer", "legal"],
  premium: ["premium", "glass", "logo", "badge", "spotlight"],
};

function scoreEntry(
  entry: FooterCatalogEntry,
  input: FilterFootersInput
): number {
  let score = 50;

  if (input.closureIntent && entry.closureIntent === input.closureIntent) {
    score += 40;
  }

  if (input.groups?.includes(entry.group)) score += 25;

  if (input.tags?.length) {
    const overlap = input.tags.filter((t) => entry.tags.includes(t)).length;
    score += overlap * 10;
  }

  if (input.visualWeight && entry.selectionHints.visualWeight === input.visualWeight) {
    score += 15;
  }

  if (entry.selectionHints.bestFor.includes(input.closureIntent ?? "")) {
    score += 10;
  }

  return score;
}

export function filterFooters(
  catalog: FooterCatalogEntry[],
  input: FilterFootersInput = {}
): FilterFootersResult {
  const limit = input.limit ?? 10;
  let filtered = catalog.filter((e) => e.status === "active");

  if (input.closureIntent) {
    filtered = filtered.filter((e) => e.closureIntent === input.closureIntent);
  }

  if (input.groups?.length) {
    filtered = filtered.filter((e) => input.groups!.includes(e.group));
  }

  if (input.tags?.length) {
    filtered = filtered.filter((e) =>
      input.tags!.some((t) => e.tags.includes(t))
    );
  }

  if (input.visualWeight) {
    filtered = filtered.filter(
      (e) => e.selectionHints.visualWeight === input.visualWeight
    );
  }

  const scored = filtered
    .map((entry) => ({ entry, score: scoreEntry(entry, input) }))
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));

  const parts: string[] = [];
  if (input.closureIntent) parts.push(`closureIntent=${input.closureIntent}`);
  if (input.groups?.length) parts.push(`groups=${input.groups.join(",")}`);
  if (input.tags?.length) parts.push(`tags=${input.tags.join(",")}`);
  if (input.visualWeight) parts.push(`visualWeight=${input.visualWeight}`);

  return {
    candidates: scored.slice(0, limit).map((s) => s.entry),
    totalMatched: filtered.length,
    filterReason: parts.length ? parts.join("; ") : "default footer filter",
  };
}

export { INTENT_TAGS };
