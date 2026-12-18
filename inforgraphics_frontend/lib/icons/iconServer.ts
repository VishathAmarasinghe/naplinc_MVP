export const DEFAULT_ICON_COLOR = "#111111";

export const ALLOWED_ICON_COLLECTIONS: Array<{ prefix: string; label: string }> = [
  { prefix: "logos", label: "SVG Logos" },
  { prefix: "material-symbols", label: "Material Symbols" },
  { prefix: "ph", label: "Phosphor" },
  { prefix: "tabler", label: "Tabler Icons" },
  { prefix: "heroicons", label: "Heroicons" },
  { prefix: "fluent", label: "Fluent UI System Icons" },
];

export type IconCollectionsResponse = Record<
  string,
  { name?: string; total?: number }
>;

export type CollectionIconsResponse = {
  categories?: Record<string, string[]>;
  uncategorized?: string[];
};

export function getIconServerBaseUrl(): string {
  const base =
    process.env.NEXT_PUBLIC_ICON_SERVER_BASE_URL?.replace(/\/$/, "") ||
    "http://localhost:4000";
  return base;
}

export function buildIconSvgUrl(
  prefix: string,
  name: string,
  color: string = DEFAULT_ICON_COLOR,
  sizePx?: number
): string {
  const params = new URLSearchParams({ color });
  if (sizePx != null && sizePx > 0) {
    const size = String(Math.round(sizePx));
    params.set("width", size);
    params.set("height", size);
  }
  return `${getIconServerBaseUrl()}/${prefix}/${name}.svg?${params.toString()}`;
}

export async function fetchIconCollections(): Promise<
  Array<{ prefix: string; title: string; total?: number }>
> {
  const response = await fetch(`${getIconServerBaseUrl()}/collections`);
  if (!response.ok) {
    throw new Error(`Failed to load icon collections (${response.status})`);
  }

  const payload = (await response.json()) as IconCollectionsResponse;
  const metaByPrefix = Object.fromEntries(
    Object.entries(payload).map(([prefix, info]) => [
      prefix,
      { title: info.name || prefix, total: info.total },
    ])
  );

  return ALLOWED_ICON_COLLECTIONS.filter((item) => !!metaByPrefix[item.prefix]).map(
    (item) => ({
      prefix: item.prefix,
      title: item.label,
      total: metaByPrefix[item.prefix].total,
    })
  );
}

export async function fetchCollectionIcons(prefix: string): Promise<string[]> {
  const response = await fetch(
    `${getIconServerBaseUrl()}/collection?prefix=${encodeURIComponent(prefix)}`
  );
  if (!response.ok) {
    throw new Error(`Failed to load "${prefix}" icons (${response.status})`);
  }

  const payload = (await response.json()) as CollectionIconsResponse;
  const categoryIcons = Object.values(payload.categories || {}).flat();
  const uncategorized = payload.uncategorized || [];
  return Array.from(new Set([...categoryIcons, ...uncategorized]));
}
