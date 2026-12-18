/** Fallback list when Google Fonts API key is not configured. */
export const POPULAR_GOOGLE_FONTS = [
  "ABeeZee",
  "Abril Fatface",
  "Alfa Slab One",
  "Anton",
  "Archivo",
  "Archivo Black",
  "Arvo",
  "Bangers",
  "Bebas Neue",
  "Big Shoulders Display",
  "Black Han Sans",
  "Bricolage Grotesque",
  "Bungee",
  "Cantarell",
  "Chivo",
  "DM Sans",
  "DM Serif Display",
  "Fjalla One",
  "Fugaz One",
  "Gentium Pro",
  "Gravitas One",
  "IBM Plex Sans",
  "IBM Plex Sans Condensed",
  "Inter",
  "Jost",
  "Lato",
  "League Spartan",
  "Libre Baskerville",
  "Lora",
  "Merriweather",
  "Montserrat",
  "Mulish",
  "Nixie One",
  "Nunito",
  "Open Sans",
  "Oswald",
  "Overpass",
  "Playfair Display",
  "Poetsen One",
  "Poppins",
  "Pontano Sans",
  "Prompt",
  "PT Serif",
  "Questrial",
  "Roboto",
  "Roboto Mono",
  "Rozha One",
  "Rubik",
  "Sansita",
  "Shrikhand",
  "Space Grotesk",
  "Syne",
  "Teko",
  "Ubuntu",
  "Ultra",
  "Unbounded",
  "Varela",
  "Work Sans",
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
    const families =
      data.items?.map((item) => item.family).filter(Boolean) ?? [];
    return families.length > 0 ? families : [...POPULAR_GOOGLE_FONTS];
  } catch {
    return [...POPULAR_GOOGLE_FONTS];
  }
}
