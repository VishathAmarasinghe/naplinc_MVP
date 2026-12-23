import { env } from "../../../../config/env";

export type IconSuggestion = {
  prefix: string;
  name: string;
};

const ALLOWED_PREFIXES = new Set([
  "logos",
  "material-symbols",
  "ph",
  "tabler",
  "heroicons",
  "fluent",
]);

type CollectionIconsResponse = {
  categories?: Record<string, string[]>;
  uncategorized?: string[];
};

const iconListCache = new Map<string, string[]>();

export function isAllowedIconPrefix(prefix: string): boolean {
  return ALLOWED_PREFIXES.has(prefix);
}

export async function fetchCollectionIconNames(prefix: string): Promise<string[]> {
  if (!isAllowedIconPrefix(prefix)) {
    throw new Error(
      `Icon prefix "${prefix}" is not allowed. Use one of: ${[...ALLOWED_PREFIXES].join(", ")}`
    );
  }

  const cached = iconListCache.get(prefix);
  if (cached) return cached;

  const base = env.ICON_SERVER_BASE_URL.replace(/\/$/, "");
  const response = await fetch(
    `${base}/collection?prefix=${encodeURIComponent(prefix)}`,
    { signal: AbortSignal.timeout(15_000) }
  );

  if (!response.ok) {
    throw new Error(`Failed to load icons for "${prefix}" (${response.status})`);
  }

  const payload = (await response.json()) as CollectionIconsResponse;
  const categoryIcons = Object.values(payload.categories ?? {}).flat();
  const uncategorized = payload.uncategorized ?? [];
  const names = Array.from(new Set([...categoryIcons, ...uncategorized]));
  iconListCache.set(prefix, names);
  return names;
}

export async function iconNameExists(prefix: string, name: string): Promise<boolean> {
  if (!isAllowedIconPrefix(prefix)) return false;
  const names = await fetchCollectionIconNames(prefix);
  return names.includes(name);
}

export async function resolveValidIconName(
  prefix: string,
  requestedName: string
): Promise<string> {
  const trimmed = requestedName.trim();
  if (await iconNameExists(prefix, trimmed)) return trimmed;
  const suggestions = await suggestIconsFromCollection(prefix, trimmed, 1);
  return suggestions[0]?.name ?? trimmed;
}

export async function suggestIconsFromCollection(
  prefix: string,
  query: string,
  limit = 12
): Promise<IconSuggestion[]> {
  const names = await fetchCollectionIconNames(prefix);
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

  return scored.map(({ name }) => ({ prefix, name }));
}

export function clearIconsCache(): void {
  iconListCache.clear();
}
