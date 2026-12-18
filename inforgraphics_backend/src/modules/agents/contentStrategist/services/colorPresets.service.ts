import fs from "fs";
import { resolveColorPresetsPath } from "../lib/paths";

export type ColorPresetSummary = {
  id: string;
  slug: string;
  name: string;
  category: string;
  theme: string;
  sampleColors: {
    background: string;
    primary: string;
    accent: string;
    textPrimary: string;
  };
};

type RawColorPreset = {
  name: string;
  category: string;
  theme: string;
  colors: {
    background?: string;
    primary?: string;
    accent?: string;
    textPrimary?: string;
  };
};

function slugifyPresetName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

let cached: ColorPresetSummary[] | null = null;

export function loadColorPresets(): ColorPresetSummary[] {
  if (cached) return cached;
  const raw = JSON.parse(
    fs.readFileSync(resolveColorPresetsPath(), "utf8")
  ) as RawColorPreset[];

  cached = raw.map((item) => {
    const slug = slugifyPresetName(item.name);
    const id = `${item.category}-${slug}`;
    return {
      id,
      slug,
      name: item.name,
      category: item.category,
      theme: item.theme,
      sampleColors: {
        background: item.colors.background ?? "#FFFFFF",
        primary: item.colors.primary ?? "#2563EB",
        accent: item.colors.accent ?? "#0EA5E9",
        textPrimary: item.colors.textPrimary ?? "#0F172A",
      },
    };
  });
  return cached;
}

export function getColorPresetById(id: string): ColorPresetSummary | undefined {
  return loadColorPresets().find((p) => p.id === id);
}

export function clearColorPresetsCache(): void {
  cached = null;
}
