import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import { suggestIconsFromCollection } from "../../shared/catalog";

export type IconValidationResult =
  | { ok: true; spec: SemanticLayoutSpec; fixes: Array<{ key: string; from: string; to: string }> }
  | { ok: false; errors: string[] };

async function resolveIconName(
  prefix: string,
  name: string,
  query: string
): Promise<string | null> {
  try {
    const suggestions = await suggestIconsFromCollection(prefix, query || name, 8);
    const exact = suggestions.find((s) => s.name === name);
    if (exact) return exact.name;
    return suggestions[0]?.name ?? null;
  } catch {
    return name || null;
  }
}

export async function validateAndFixSpecIcons(
  spec: SemanticLayoutSpec
): Promise<IconValidationResult> {
  const icons = { ...spec.icons };
  const fixes: Array<{ key: string; from: string; to: string }> = [];
  const prefix = spec.designIntent.iconTheme;

  for (const section of spec.sections) {
    for (const block of section.blocks) {
      if (block.type === "kpi" || block.type === "feature") {
        const key = block.iconKey ?? `${section.id}-${block.type}`;
        const existing = icons[key];
        const query =
          block.type === "feature" && block.iconQuery
            ? block.iconQuery
            : block.type === "kpi"
              ? block.label
              : block.content;

        if (existing?.name) {
          const resolved = await resolveIconName(prefix, existing.name, query);
          if (resolved && resolved !== existing.name) {
            fixes.push({ key, from: existing.name, to: resolved });
            icons[key] = { prefix, name: resolved };
          }
        } else if (query) {
          const resolved = await resolveIconName(prefix, query, query);
          if (resolved) {
            icons[key] = { prefix, name: resolved };
          }
        }
      }
    }
  }

  const prefixes = new Set(Object.values(icons).map((i) => i.prefix));
  if (prefixes.size > 1) {
    return { ok: false, errors: ["All icons must use the same prefix."] };
  }

  return {
    ok: true,
    spec: { ...spec, icons },
    fixes,
  };
}
