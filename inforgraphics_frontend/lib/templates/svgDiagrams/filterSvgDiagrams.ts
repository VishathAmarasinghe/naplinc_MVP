import type {
  DiagramSemanticType,
  FilterSvgDiagramsInput,
  FilterSvgDiagramsResult,
  SvgDiagramCatalogEntry,
} from "./types";

const SEMANTIC_TYPE_MAP: Record<
  DiagramSemanticType,
  { types: string[]; categories?: string[] }
> = {
  process_sequence: {
    types: ["sequence"],
    categories: ["sequence-pipeline", "sequence-snake-compact", "sequence-folded-compact"],
  },
  process_timeline: {
    types: ["timeline", "timeline-horizontal", "chronology"],
  },
  process_timeline_vertical: {
    types: ["timeline-vertical"],
  },
  funnel_stages: {
    types: ["funnel"],
  },
  hub_cycle: {
    types: ["cycle", "cycle2", "cycle3"],
  },
  chronology: {
    types: ["chronology"],
  },
  swot_matrix: {
    types: ["swot"],
  },
  input_output_flow: {
    types: [],
  },
};

function scoreEntry(
  entry: SvgDiagramCatalogEntry,
  input: FilterSvgDiagramsInput
): number {
  let score = 100 - Math.min(entry.rank, 99);

  if (input.orientation && entry.orientation === input.orientation) {
    score += 20;
  }

  if (input.needsIcons === true && entry.hasIcons) {
    score += 15;
  } else if (input.needsIcons === false && !entry.hasIcons) {
    score += 5;
  }

  if (input.needsCentralSubject === true && entry.requireCentralSubject) {
    score += 25;
  }

  if (input.semanticType) {
    const map = SEMANTIC_TYPE_MAP[input.semanticType];
    if (map.types.includes(entry.type)) score += 30;
    if (map.categories?.some((c) => entry.category.startsWith(c))) score += 10;
  }

  if (input.types?.includes(entry.type)) score += 25;

  return score;
}

export function filterSvgDiagrams(
  catalog: SvgDiagramCatalogEntry[],
  input: FilterSvgDiagramsInput = {}
): FilterSvgDiagramsResult {
  const limit = input.limit ?? 20;
  let filtered = [...catalog];

  if (input.hasAssets === true) {
    filtered = filtered.filter((e) => e.hasAssets);
  }

  if (input.types?.length) {
    filtered = filtered.filter((e) => input.types!.includes(e.type));
  } else if (input.semanticType) {
    const map = SEMANTIC_TYPE_MAP[input.semanticType];
    if (map.types.length > 0) {
      filtered = filtered.filter((e) => map.types.includes(e.type));
    } else {
      filtered = [];
    }
  }

  if (input.itemCount !== undefined) {
    filtered = filtered.filter((e) => e.count === input.itemCount);
  } else if (
    input.itemCountMin !== undefined ||
    input.itemCountMax !== undefined
  ) {
    const min = input.itemCountMin ?? 0;
    const max = input.itemCountMax ?? Number.MAX_SAFE_INTEGER;
    filtered = filtered.filter((e) => e.count >= min && e.count <= max);
  }

  if (input.orientation) {
    filtered = filtered.filter(
      (e) => e.orientation === input.orientation || e.orientation === "unknown"
    );
  }

  if (input.needsIcons === true) {
    filtered = filtered.filter((e) => e.hasIcons);
  }

  if (input.needsCentralSubject === true) {
    filtered = filtered.filter((e) => e.requireCentralSubject);
  }

  const scored = filtered
    .map((entry) => ({ entry, score: scoreEntry(entry, input) }))
    .sort((a, b) => b.score - a.score || a.entry.rank - b.entry.rank);

  const candidates = scored.slice(0, limit).map((s) => s.entry);

  const parts: string[] = [];
  if (input.semanticType) parts.push(`semanticType=${input.semanticType}`);
  if (input.types?.length) parts.push(`types=${input.types.join(",")}`);
  if (input.itemCount !== undefined) parts.push(`count=${input.itemCount}`);
  else if (
    input.itemCountMin !== undefined ||
    input.itemCountMax !== undefined
  ) {
    parts.push(
      `count=${input.itemCountMin ?? 0}-${input.itemCountMax ?? "∞"}`
    );
  }
  if (input.hasAssets) parts.push("hasAssets=true");

  return {
    candidates,
    totalMatched: filtered.length,
    filterReason: parts.length ? parts.join("; ") : "default pilot filter",
  };
}

export { SEMANTIC_TYPE_MAP };
