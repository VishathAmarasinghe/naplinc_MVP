import type { StrategistHandoff } from "../types";
import {
  fetchCollectionIconNames,
  isAllowedIconPrefix,
  suggestIconsFromCollection,
} from "../services/iconsClient.service";

type IconFix = {
  blockId: string;
  from: string;
  to: string;
};

/**
 * Ensures every iconSemantic.name exists in the icon catalog. Invalid names are
 * replaced with the best fuzzy match from suggest_icons logic.
 */
export async function validateAndFixHandoffIconSemantics(
  handoff: StrategistHandoff
): Promise<
  | { ok: true; handoff: StrategistHandoff; fixes: IconFix[] }
  | { ok: false; errors: string[]; fixes: IconFix[] }
> {
  const prefix = handoff.iconCollectionLock.prefix;
  if (!isAllowedIconPrefix(prefix)) {
    return {
      ok: false,
      errors: [`Icon prefix "${prefix}" is not in the allowed catalog.`],
      fixes: [],
    };
  }

  let catalog: string[];
  try {
    catalog = await fetchCollectionIconNames(prefix);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errors: [
        `Could not load icon catalog for "${prefix}". Is the icon server running? ${message}`,
      ],
      fixes: [],
    };
  }

  const catalogSet = new Set(catalog);
  const fixes: IconFix[] = [];
  const errors: string[] = [];
  const fallbackName = catalog[0] ?? "info";

  const fixBlock = (block: {
    blockId: string;
    iconSemantic?: { prefix: string; name: string };
  }) => {
    if (!block.iconSemantic?.name) return;
    const name = block.iconSemantic.name.trim();
    if (!name) {
      block.iconSemantic.name = fallbackName;
      fixes.push({ blockId: block.blockId, from: "", to: fallbackName });
      return;
    }
    if (catalogSet.has(name)) return;

    const suggestions = suggestIconsFromCollectionSync(prefix, name, catalog, 1);
    const resolved = suggestions[0]?.name ?? fallbackName;
    fixes.push({ blockId: block.blockId, from: name, to: resolved });
    block.iconSemantic.name = resolved;
    block.iconSemantic.prefix = prefix;
  };

  const walkSections = (sections: StrategistHandoff["sections"]) => {
    for (const section of sections) {
      for (const block of section.blocks) {
        fixBlock(block);
      }
      if (section.nestedSections?.length) {
        walkSections(section.nestedSections);
      }
    }
  };

  walkSections(handoff.sections);

  if (errors.length > 0) {
    return { ok: false, errors, fixes };
  }

  return { ok: true, handoff, fixes };
}

/** Local fuzzy match using a preloaded catalog (same scoring as suggestIconsFromCollection). */
function suggestIconsFromCollectionSync(
  prefix: string,
  query: string,
  names: string[],
  limit: number
) {
  const q = query.trim().toLowerCase();
  if (!q) {
    return names.slice(0, limit).map((name) => ({ prefix, name }));
  }

  const scored = names
    .map((name) => {
      const lower = name.toLowerCase();
      let score = 0;
      if (lower === q) score = 100;
      else if (lower.startsWith(q)) score = 80;
      else if (lower.includes(q)) score = 50;
      else {
        const tokens = q.split(/[\s-_]+/).filter(Boolean);
        score = tokens.some((t) => lower.includes(t)) ? 30 : 0;
      }
      return { name, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (scored.length === 0) {
    return names.slice(0, limit).map((name) => ({ prefix, name }));
  }

  return scored.map(({ name }) => ({ prefix, name }));
}
