export interface FontSpec {
  family: string;
  weight: string;
}

const loadedFamilies = new Set<string>();

function encodeFamily(family: string): string {
  return family.trim().replace(/\s+/g, '+');
}

function buildFamilyParam(family: string, weights: string[]): string {
  const unique = [...new Set(weights.filter(Boolean))].sort();
  if (unique.length === 0) return `family=${encodeFamily(family)}`;
  if (unique.length === 1) return `family=${encodeFamily(family)}:wght@${unique[0]}`;
  return `family=${encodeFamily(family)}:wght@${unique.join(';')}`;
}

export function buildGoogleFontsHref(specs: FontSpec[]): string {
  const byFamily = new Map<string, Set<string>>();
  for (const spec of specs) {
    const weights = byFamily.get(spec.family) ?? new Set<string>();
    weights.add(spec.weight || '400');
    weights.add('400');
    weights.add('700');
    byFamily.set(spec.family, weights);
  }
  const params = [...byFamily.entries()].map(([family, weights]) =>
    buildFamilyParam(family, [...weights])
  );
  return `https://fonts.googleapis.com/css2?${params.join('&')}&display=swap`;
}

/** Inject or update a Google Fonts stylesheet for the editor. */
export function loadGoogleFonts(specs: FontSpec[], linkId = 'carousel-editor-fonts'): void {
  if (typeof document === 'undefined') return;
  const href = buildGoogleFontsHref(specs);
  let link = document.getElementById(linkId) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
  for (const spec of specs) {
    loadedFamilies.add(spec.family);
  }
}

export function fontFamilyStyle(family: string): string {
  return `"${family}", system-ui, sans-serif`;
}
