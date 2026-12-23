import fs from "fs";
import { resolveColorPresetsPath } from "../lib/paths";

export type DesignThemeTokens = {
  background: string;
  surface: string;
  primary: string;
  secondary: string;
  accent: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  chart: string[];
};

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

export type ColorPresetFull = ColorPresetSummary & {
  colors: DesignThemeTokens;
};

type RawColorPreset = {
  name: string;
  category: string;
  theme: string;
  colors: Partial<DesignThemeTokens> & { chart?: string[] };
};

const DEFAULT_TOKENS: DesignThemeTokens = {
  background: "#FFFFFF",
  surface: "#F6F8FC",
  primary: "#2563EB",
  secondary: "#60A5FA",
  accent: "#0EA5E9",
  textPrimary: "#0F172A",
  textSecondary: "#475569",
  border: "#E2E8F0",
  chart: ["#2563EB", "#0EA5E9", "#22C55E", "#F59E0B", "#8B5CF6"],
};

function normalizeHex(input: string): string {
  let hex = input.trim().replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "#000000";
  return `#${hex.toLowerCase()}`;
}

export function normalizePresetColors(
  raw: Partial<DesignThemeTokens> & { chart?: string[] }
): DesignThemeTokens {
  return {
    background: normalizeHex(raw.background ?? DEFAULT_TOKENS.background),
    surface: normalizeHex(raw.surface ?? DEFAULT_TOKENS.surface),
    primary: normalizeHex(raw.primary ?? DEFAULT_TOKENS.primary),
    secondary: normalizeHex(
      raw.secondary ?? raw.accent ?? DEFAULT_TOKENS.secondary
    ),
    accent: normalizeHex(raw.accent ?? DEFAULT_TOKENS.accent),
    textPrimary: normalizeHex(raw.textPrimary ?? DEFAULT_TOKENS.textPrimary),
    textSecondary: normalizeHex(
      raw.textSecondary ?? DEFAULT_TOKENS.textSecondary
    ),
    border: normalizeHex(raw.border ?? DEFAULT_TOKENS.border),
    chart: (raw.chart ?? DEFAULT_TOKENS.chart).map(normalizeHex),
  };
}

function slugifyPresetName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

let cached: ColorPresetFull[] | null = null;

function mapRawPreset(item: RawColorPreset): ColorPresetFull {
  const slug = slugifyPresetName(item.name);
  const id = `${item.category}-${slug}`;
  const colors = normalizePresetColors(item.colors);
  return {
    id,
    slug,
    name: item.name,
    category: item.category,
    theme: item.theme,
    colors,
    sampleColors: {
      background: colors.background,
      primary: colors.primary,
      accent: colors.accent,
      textPrimary: colors.textPrimary,
    },
  };
}

export function loadColorPresets(): ColorPresetSummary[] {
  return loadColorPresetsFull();
}

export function loadColorPresetsFull(): ColorPresetFull[] {
  if (cached) return cached;
  const raw = JSON.parse(
    fs.readFileSync(resolveColorPresetsPath(), "utf8")
  ) as RawColorPreset[];

  cached = raw.map(mapRawPreset);
  return cached;
}

export function getColorPresetById(id: string): ColorPresetSummary | undefined {
  return loadColorPresetsFull().find((p) => p.id === id);
}

export function getColorPresetFullById(id: string): ColorPresetFull | undefined {
  return loadColorPresetsFull().find((p) => p.id === id);
}

export function clearColorPresetsCache(): void {
  cached = null;
}
