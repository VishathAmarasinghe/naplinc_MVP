import { CAROUSEL_API_CONFIG } from '@/lib/api/config';

export interface CarouselColorPalette {
  id: string;
  slug: string;
  variant: string;
  background: string;
  textColor: string;
  accentColor: string;
  sortOrder: number;
}

export interface CarouselPaletteVariantGroup {
  key: string;
  label: string;
  palettes: CarouselColorPalette[];
}

export interface CarouselColorPalettesResponse {
  variants: CarouselPaletteVariantGroup[];
}

export async function fetchColorPalettes(): Promise<CarouselColorPalettesResponse> {
  const res = await fetch(`${CAROUSEL_API_CONFIG.BASE_URL}/color-palettes`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to load color palettes (${res.status})`);
  }
  return res.json() as Promise<CarouselColorPalettesResponse>;
}

export async function fetchColorPaletteById(
  id: string
): Promise<CarouselColorPalette> {
  const res = await fetch(`${CAROUSEL_API_CONFIG.BASE_URL}/color-palettes/${id}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to load palette (${res.status})`);
  }
  return res.json() as Promise<CarouselColorPalette>;
}
