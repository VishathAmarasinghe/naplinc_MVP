/** Token set from `public/color_presets.json` */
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

export type ColorPresetRecord = {
  id: string;
  slug: string;
  name: string;
  category: string;
  theme: string;
  colors: DesignThemeTokens;
};

export const DESIGN_CATEGORY_LABELS: Record<string, string> = {
  corporate: "Corporate",
  nature: "Nature",
  health: "Health",
  love: "Love",
  education: "Education",
  finance: "Finance",
  fitness: "Fitness",
  food: "Food",
  minimal: "Minimal",
};

export interface DesignThemeState {
  paletteId: string | null;
  paletteSlug: string | null;
  paletteName: string | null;
  isCustom: boolean;
  tokens: DesignThemeTokens;
}

export const DEFAULT_DESIGN_TOKENS: DesignThemeTokens = {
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

export const DEFAULT_DESIGN_THEME: DesignThemeState = {
  paletteId: null,
  paletteSlug: null,
  paletteName: null,
  isCustom: true,
  tokens: DEFAULT_DESIGN_TOKENS,
};

/** Normalize user/API hex to #RRGGBB */
export function normalizeHex(input: string): string {
  let hex = input.trim().replace(/^#/, "").replace(/\./g, "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
    return "#000000";
  }
  return `#${hex.toLowerCase()}`;
}

export function slugifyPresetName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function normalizePresetColors(
  raw: Partial<DesignThemeTokens> & { chart?: string[] }
): DesignThemeTokens {
  return {
    background: normalizeHex(raw.background ?? DEFAULT_DESIGN_TOKENS.background),
    surface: normalizeHex(raw.surface ?? DEFAULT_DESIGN_TOKENS.surface),
    primary: normalizeHex(raw.primary ?? DEFAULT_DESIGN_TOKENS.primary),
    secondary: normalizeHex(
      raw.secondary ?? raw.accent ?? DEFAULT_DESIGN_TOKENS.secondary
    ),
    accent: normalizeHex(raw.accent ?? DEFAULT_DESIGN_TOKENS.accent),
    textPrimary: normalizeHex(
      raw.textPrimary ?? DEFAULT_DESIGN_TOKENS.textPrimary
    ),
    textSecondary: normalizeHex(
      raw.textSecondary ?? DEFAULT_DESIGN_TOKENS.textSecondary
    ),
    border: normalizeHex(raw.border ?? DEFAULT_DESIGN_TOKENS.border),
    chart: (raw.chart ?? DEFAULT_DESIGN_TOKENS.chart).map(normalizeHex),
  };
}
