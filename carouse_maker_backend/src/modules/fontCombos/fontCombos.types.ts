export interface CarouselFontComboDto {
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

export interface CarouselFontCombosResponse {
  categories: { key: string; label: string }[];
  combos: CarouselFontComboDto[];
}
