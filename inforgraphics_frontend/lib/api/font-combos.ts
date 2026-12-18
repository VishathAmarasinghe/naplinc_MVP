export interface InfographicFontCombo {
  id: string;
  slug: string;
  label: string;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  categories: string[];
  isFeatured: boolean;
  sortOrder: number;
}

export interface FontComboCategory {
  key: string;
  label: string;
}

export interface InfographicFontCombosResponse {
  categories: FontComboCategory[];
  combos: InfographicFontCombo[];
}

export async function fetchFontCombos(
  category = "all"
): Promise<InfographicFontCombosResponse> {
  const res = await fetch("/font_combos.json", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load font combos (${res.status})`);
  }
  const data = (await res.json()) as InfographicFontCombosResponse;

  if (!category || category === "all") {
    return {
      categories: data.categories,
      combos: [...data.combos].sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }

  const combos = data.combos
    .filter((c) => c.categories.includes(category))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return { categories: data.categories, combos };
}
