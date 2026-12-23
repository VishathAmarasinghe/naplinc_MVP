import fs from "fs";
import { resolveFontCombosPath } from "../lib/paths";

export type FontComboSummary = {
  id: string;
  slug: string;
  label: string;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  categories: string[];
  isFeatured: boolean;
};

type FontCombosFile = {
  combos: Array<{
    id: string;
    slug: string;
    label: string;
    headingFontFamily: string;
    headingFontWeight?: string;
    bodyFontFamily: string;
    bodyFontWeight?: string;
    categories?: string[];
    isFeatured?: boolean;
  }>;
};

let cached: FontComboSummary[] | null = null;

export function loadFontCombos(): FontComboSummary[] {
  if (cached) return cached;
  const raw = JSON.parse(
    fs.readFileSync(resolveFontCombosPath(), "utf8")
  ) as FontCombosFile;

  cached = raw.combos.map((combo) => ({
    id: combo.id,
    slug: combo.slug,
    label: combo.label,
    headingFontFamily: combo.headingFontFamily,
    headingFontWeight: combo.headingFontWeight ?? "700",
    bodyFontFamily: combo.bodyFontFamily,
    bodyFontWeight: combo.bodyFontWeight ?? "400",
    categories: combo.categories ?? [],
    isFeatured: Boolean(combo.isFeatured),
  }));
  return cached;
}

export function getFontComboById(id: string): FontComboSummary | undefined {
  return loadFontCombos().find((c) => c.id === id);
}

export function clearFontCombosCache(): void {
  cached = null;
}
