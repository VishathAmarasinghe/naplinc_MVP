import { FONT_CATALOG, FONT_PAIRS, FONT_ROLES, PALETTES } from '@vb/schema';
import { Hono } from 'hono';

/** What the colour and font pickers offer. A pick is saved with the `setPalette` and `setFont` operations. */
export function themeRoutes(): Hono {
  return new Hono().get('/', (c) => c.json({
    palettes: PALETTES,
    fontRoles: FONT_ROLES,
    fontPairs: FONT_PAIRS,
    fonts: FONT_CATALOG.map(({ family, generic, weights }) => ({ family, generic, weights })),
  }));
}
