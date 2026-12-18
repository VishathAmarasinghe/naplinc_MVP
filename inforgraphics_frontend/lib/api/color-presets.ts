import {
  DESIGN_CATEGORY_LABELS,
  normalizePresetColors,
  slugifyPresetName,
  type ColorPresetRecord,
  type DesignThemeTokens,
} from "@/lib/theme/designColors";

export type InfographicPaletteVariantGroup = {
  key: string;
  label: string;
  palettes: ColorPresetRecord[];
};

export type InfographicColorPresetsResponse = {
  variants: InfographicPaletteVariantGroup[];
};

type RawColorPreset = {
  name: string;
  category: string;
  theme: string;
  colors: Partial<DesignThemeTokens> & { chart?: string[] };
};

export async function fetchColorPresets(): Promise<InfographicColorPresetsResponse> {
  const res = await fetch("/color_presets.json", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load color presets (${res.status})`);
  }
  const raw = (await res.json()) as RawColorPreset[];

  const byCategory = new Map<string, ColorPresetRecord[]>();

  for (const item of raw) {
    const slug = slugifyPresetName(item.name);
    const id = `${item.category}-${slug}`;
    const record: ColorPresetRecord = {
      id,
      slug,
      name: item.name,
      category: item.category,
      theme: item.theme,
      colors: normalizePresetColors(item.colors),
    };
    const list = byCategory.get(item.category) ?? [];
    list.push(record);
    byCategory.set(item.category, list);
  }

  const variants: InfographicPaletteVariantGroup[] = [...byCategory.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, palettes]) => ({
      key,
      label: DESIGN_CATEGORY_LABELS[key] ?? key,
      palettes,
    }));

  return { variants };
}
