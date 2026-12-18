export interface SlideColorTriplet {
  background: string;
  textColor: string;
  accentColor: string;
}

export interface SlideThemeState extends SlideColorTriplet {
  paletteId: string | null;
  paletteSlug: string | null;
  isCustom: boolean;
}

export const DEFAULT_SLIDE_COLORS: SlideColorTriplet = {
  background: '#ffffff',
  textColor: '#111827',
  accentColor: '#abbcd3',
};

export const DEFAULT_SLIDE_THEME: SlideThemeState = {
  ...DEFAULT_SLIDE_COLORS,
  paletteId: null,
  paletteSlug: null,
  isCustom: true,
};

/** Normalize user/API hex to #RRGGBB */
export function normalizeHex(input: string): string {
  let hex = input.trim().replace(/^#/, '').replace(/\./g, '');
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
    return '#000000';
  }
  return `#${hex.toLowerCase()}`;
}
