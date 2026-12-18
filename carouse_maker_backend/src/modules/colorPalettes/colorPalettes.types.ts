export interface CarouselColorPaletteDto {
  id: string;
  slug: string;
  variant: string;
  background: string;
  textColor: string;
  accentColor: string;
  sortOrder: number;
}

export interface CarouselPaletteVariantGroupDto {
  key: string;
  label: string;
  palettes: CarouselColorPaletteDto[];
}

export interface CarouselColorPalettesResponse {
  variants: CarouselPaletteVariantGroupDto[];
}
