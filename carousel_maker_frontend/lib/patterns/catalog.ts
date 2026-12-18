import cssRaw from './css-patterns.json';
import raw from './patterns.json';
import type { CarouselPattern, PatternCatalog } from './types';

const catalog = raw as PatternCatalog;
const cssPatterns = (cssRaw as { patterns: CarouselPattern[] }).patterns;

export const PATTERN_CATALOG = catalog;
export const DEFAULT_PATTERN_OPACITY = catalog.defaultOpacity;
export const CAROUSEL_PATTERNS: CarouselPattern[] = [
  ...catalog.patterns,
  ...cssPatterns,
];
export const FEATURED_PATTERNS = CAROUSEL_PATTERNS.filter((p) => p.featured);
export const SEAMLESS_PATTERNS = CAROUSEL_PATTERNS.filter((p) => p.id.startsWith('seamless-'));
export const OTHER_PATTERNS = CAROUSEL_PATTERNS.filter(
  (p) => !p.featured && !p.id.startsWith('seamless-')
);

const byId = new Map(CAROUSEL_PATTERNS.map((p) => [p.id, p]));

export function getPatternById(id: string): CarouselPattern | undefined {
  return byId.get(id);
}
