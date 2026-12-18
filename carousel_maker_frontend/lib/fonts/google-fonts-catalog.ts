/** Fallback list when Google Fonts API key is not configured. */
export const POPULAR_GOOGLE_FONTS = [
  'ABeeZee',
  'Abel',
  'Abril Fatface',
  'Alfa Slab One',
  'Anton',
  'Archivo',
  'Archivo Black',
  'Architects Daughter',
  'Arvo',
  'Bangers',
  'Bebas Neue',
  'Big Shoulders Display',
  'Black Han Sans',
  'Bricolage Grotesque',
  'Bungee',
  'Bungee Hairline',
  'Cantarell',
  'Chakra Petch',
  'Chewy',
  'Chivo',
  'Courgette',
  'Crimson Text',
  'DM Sans',
  'DM Serif Display',
  'Dancing Script',
  'Fjalla One',
  'Fredoka',
  'Fugaz One',
  'Gentium Pro',
  'Gravitas One',
  'IBM Plex Sans',
  'IBM Plex Sans Condensed',
  'Inter',
  'JetBrains Mono',
  'Jost',
  'Kalam',
  'Karla',
  'Lato',
  'League Spartan',
  'Libre Baskerville',
  'Lora',
  'Merriweather',
  'Montserrat',
  'Mulish',
  'Nixie One',
  'Nunito',
  'Open Sans',
  'Oswald',
  'Overpass',
  'Paytone One',
  'Permanent Marker',
  'Playfair Display',
  'Poetsen One',
  'Poppins',
  'Pontano Sans',
  'Prompt',
  'PT Serif',
  'Questrial',
  'Rajdhani',
  'Roboto',
  'Roboto Mono',
  'Rosario',
  'Rozha One',
  'Rubik',
  'Sansita',
  'Shrikhand',
  'Sigmar One',
  'Sniglet',
  'Space Grotesk',
  'Syne',
  'Teko',
  'Tektur',
  'Ubuntu',
  'Ultra',
  'Unbounded',
  'Unica One',
  'Varela',
  'Varela Round',
  'Work Sans',
  'Yellowtail',
] as const;

export async function fetchGoogleFontFamilies(): Promise<string[]> {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_FONTS_API_KEY;
  if (!apiKey) return [...POPULAR_GOOGLE_FONTS];

  try {
    const res = await fetch(
      `https://www.googleapis.com/webfonts/v1/webfonts?key=${apiKey}&sort=popularity`
    );
    if (!res.ok) return [...POPULAR_GOOGLE_FONTS];
    const data = (await res.json()) as { items?: { family: string }[] };
    const families = data.items?.map((item) => item.family).filter(Boolean) ?? [];
    return families.length > 0 ? families : [...POPULAR_GOOGLE_FONTS];
  } catch {
    return [...POPULAR_GOOGLE_FONTS];
  }
}
