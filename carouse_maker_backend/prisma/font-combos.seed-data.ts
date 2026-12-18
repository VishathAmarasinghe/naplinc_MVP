export type FontComboSeed = {
  slug: string;
  heading: string;
  body: string;
  categories: string[];
  isFeatured?: boolean;
  sortOrder: number;
};

const WEIGHT_SUFFIXES = [
  'Extra Bold',
  'Semi Bold',
  'Extra Light',
  'Black',
  'Bold',
  'Thin',
  'Light',
  'Medium',
  'Regular',
] as const;

const WEIGHT_TO_CSS: Record<string, string> = {
  Thin: '100',
  'Extra Light': '200',
  Light: '300',
  Regular: '400',
  Medium: '500',
  'Semi Bold': '600',
  Bold: '700',
  'Extra Bold': '800',
  Black: '900',
};

export function parseFontName(raw: string): { family: string; weight: string } {
  const trimmed = raw.trim();
  for (const suffix of WEIGHT_SUFFIXES) {
    if (trimmed.endsWith(` ${suffix}`)) {
      return {
        family: trimmed.slice(0, -(suffix.length + 1)).trim(),
        weight: WEIGHT_TO_CSS[suffix] ?? '400',
      };
    }
  }
  return { family: trimmed, weight: '400' };
}

/** User-provided combos with category tags for the picker. */
export const FONT_COMBO_SEEDS: FontComboSeed[] = [
  { slug: 'dm-serif-dm-sans', heading: 'DM Serif Display', body: 'DM Sans', categories: ['classic', 'modern'], isFeatured: true, sortOrder: 0 },
  { slug: 'rozha-questrial', heading: 'Rozha One', body: 'Questrial', categories: ['classic', 'impactful'], isFeatured: true, sortOrder: 1 },
  { slug: 'lora-ubuntu', heading: 'Lora', body: 'Ubuntu', categories: ['classic', 'modern'], isFeatured: true, sortOrder: 2 },
  { slug: 'playfair-chivo', heading: 'Playfair Display', body: 'Chivo', categories: ['classic'], isFeatured: true, sortOrder: 3 },
  { slug: 'arvo-roboto', heading: 'Arvo', body: 'Roboto', categories: ['classic', 'modern'], isFeatured: true, sortOrder: 4 },
  { slug: 'merriweather-lora', heading: 'Merriweather Black', body: 'Lora Regular', categories: ['classic'], isFeatured: true, sortOrder: 5 },
  { slug: 'nixie-prompt', heading: 'Nixie One', body: 'Prompt', categories: ['creative', 'modern'], isFeatured: true, sortOrder: 6 },
  { slug: 'libre-space-grotesk', heading: 'Libre Baskerville', body: 'Space Grotesk', categories: ['classic', 'modern'], isFeatured: true, sortOrder: 7 },
  { slug: 'abril-poppins', heading: 'Abril Fatface', body: 'Poppins', categories: ['impactful', 'modern'], sortOrder: 8 },
  { slug: 'ultra-pt-serif', heading: 'Ultra', body: 'PT Serif', categories: ['impactful', 'classic'], sortOrder: 9 },
  { slug: 'anton-roboto', heading: 'Anton', body: 'Roboto', categories: ['impactful', 'modern'], sortOrder: 10 },
  { slug: 'alfa-gentium', heading: 'Alfa Slab One', body: 'Gentium Pro', categories: ['impactful', 'classic'], sortOrder: 11 },
  { slug: 'archivo-black-archivo', heading: 'Archivo Black', body: 'Archivo', categories: ['impactful', 'modern'], sortOrder: 12 },
  { slug: 'bangers-oswald', heading: 'Bangers', body: 'Oswald', categories: ['playful', 'impactful'], sortOrder: 13 },
  { slug: 'bebas-lato', heading: 'Bebas Neue', body: 'Lato', categories: ['impactful', 'modern'], sortOrder: 14 },
  { slug: 'gravitas-poppins', heading: 'Gravitas One', body: 'Poppins', categories: ['impactful', 'creative'], sortOrder: 15 },
  { slug: 'bungee-varela', heading: 'Bungee', body: 'Varela', categories: ['creative', 'playful'], sortOrder: 16 },
  { slug: 'black-han-inter', heading: 'Black Han Sans', body: 'Inter', categories: ['impactful', 'modern'], sortOrder: 17 },
  { slug: 'big-shoulders-inter', heading: 'Big Shoulders Display', body: 'Inter', categories: ['impactful', 'modern'], sortOrder: 18 },
  { slug: 'fjalla-cantarell', heading: 'Fjalla One', body: 'Cantarell', categories: ['impactful', 'modern'], sortOrder: 19 },
  { slug: 'syne-inter', heading: 'Syne', body: 'Inter', categories: ['modern', 'creative'], sortOrder: 20 },
  { slug: 'rubik-roboto-mono', heading: 'Rubik', body: 'Roboto Mono', categories: ['techy', 'modern'], sortOrder: 21 },
  { slug: 'league-work-sans', heading: 'League Spartan', body: 'Work Sans', categories: ['modern'], sortOrder: 22 },
  { slug: 'poppins-inter', heading: 'Poppins', body: 'Inter', categories: ['modern'], sortOrder: 23 },
  { slug: 'montserrat-work-sans', heading: 'Montserrat', body: 'Work Sans', categories: ['modern'], sortOrder: 24 },
  { slug: 'bricolage-lato', heading: 'Bricolage Grotesque', body: 'Lato', categories: ['modern'], sortOrder: 25 },
  { slug: 'ibm-plex-combo', heading: 'IBM Plex Sans Bold', body: 'IBM Plex Sans Condensed', categories: ['techy', 'modern'], sortOrder: 26 },
  { slug: 'unbounded-pontano', heading: 'Unbounded', body: 'Pontano Sans', categories: ['modern', 'creative'], sortOrder: 27 },
  { slug: 'poetsen-mulish', heading: 'Poetsen One', body: 'Mulish', categories: ['playful', 'creative'], sortOrder: 28 },
  { slug: 'shrikhand-nunito', heading: 'Shrikhand', body: 'Nunito', categories: ['playful', 'creative'], sortOrder: 29 },
  { slug: 'fugaz-lato', heading: 'Fugaz One', body: 'Lato', categories: ['impactful', 'playful'], sortOrder: 30 },
  { slug: 'sansita-overpass', heading: 'Sansita Black', body: 'Overpass', categories: ['impactful', 'modern'], sortOrder: 31 },
  { slug: 'unica-crimson', heading: 'Unica One', body: 'Crimson Text', categories: ['classic', 'impactful'], sortOrder: 32 },
  { slug: 'teko-ubuntu', heading: 'Teko', body: 'Ubuntu', categories: ['techy', 'impactful'], sortOrder: 33 },
  { slug: 'jetbrains-rubik', heading: 'JetBrains Mono', body: 'Rubik', categories: ['techy'], sortOrder: 34 },
  { slug: 'chakra-rubik', heading: 'Chakra Petch', body: 'Rubik', categories: ['techy'], sortOrder: 35 },
  { slug: 'rajdhani-inter', heading: 'Rajdhani', body: 'Inter', categories: ['techy', 'modern'], sortOrder: 36 },
  { slug: 'bungee-hairline-chakra', heading: 'Bungee Hairline', body: 'Chakra Petch', categories: ['techy', 'creative'], sortOrder: 37 },
  { slug: 'tektur-jetbrains', heading: 'Tektur', body: 'JetBrains Mono', categories: ['techy'], sortOrder: 38 },
  { slug: 'yellowtail-lato', heading: 'Yellowtail', body: 'Lato', categories: ['handwritten', 'playful'], sortOrder: 39 },
  { slug: 'courgette-libre', heading: 'Courgette', body: 'Libre Baskerville', categories: ['handwritten', 'classic'], sortOrder: 40 },
  { slug: 'permanent-abeezee', heading: 'Permanent Marker', body: 'ABeeZee', categories: ['handwritten', 'playful'], sortOrder: 41 },
  { slug: 'architects-abel', heading: 'Architects Daughter', body: 'Abel', categories: ['handwritten'], sortOrder: 42 },
  { slug: 'dancing-jost', heading: 'Dancing Script', body: 'Jost', categories: ['handwritten', 'playful'], sortOrder: 43 },
  { slug: 'kalam-rosario', heading: 'Kalam', body: 'Rosario', categories: ['handwritten'], sortOrder: 44 },
  { slug: 'sniglet-varela-round', heading: 'Sniglet', body: 'Varela Round', categories: ['playful'], sortOrder: 45 },
  { slug: 'sigmar-work-sans', heading: 'Sigmar One', body: 'Work Sans', categories: ['playful', 'impactful'], sortOrder: 46 },
  { slug: 'paytone-open-sans', heading: 'Paytone One', body: 'Open Sans', categories: ['playful', 'modern'], sortOrder: 47 },
  { slug: 'chewy-mulish', heading: 'Chewy', body: 'Mulish', categories: ['playful'], sortOrder: 48 },
  { slug: 'fredoka-karla', heading: 'Fredoka', body: 'Karla', categories: ['playful', 'modern'], sortOrder: 49 },
  { slug: 'varela-ibm-plex', heading: 'Varela Round', body: 'IBM Plex Sans', categories: ['modern', 'techy'], sortOrder: 50 },
];
