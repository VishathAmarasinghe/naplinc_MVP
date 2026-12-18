import { CAROUSEL_API_CONFIG } from '@/lib/api/config';

export interface CarouselFontCombo {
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

export interface CarouselFontCombosResponse {
  categories: FontComboCategory[];
  combos: CarouselFontCombo[];
}

export async function fetchFontCombos(
  category = 'all'
): Promise<CarouselFontCombosResponse> {
  const params = new URLSearchParams();
  if (category && category !== 'all') params.set('category', category);

  const query = params.toString();
  const url = `${CAROUSEL_API_CONFIG.BASE_URL}/font-combos${query ? `?${query}` : ''}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load font combos (${res.status})`);
  }
  return res.json() as Promise<CarouselFontCombosResponse>;
}
