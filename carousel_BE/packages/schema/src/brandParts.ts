/** What part of a brand a part on a slide shows. `replaced`: one that gave way to a sign in another form; it is left alone. */
export const BRAND_PARTS = ['name', 'handle', 'person', 'photo', 'company', 'website', 'firm', 'logo', 'swipe', 'page', 'engage', 'replaced'] as const;
/** `person`: name and handle in one text. `firm`: company and website in one text. */
export type BrandPartKind = (typeof BRAND_PARTS)[number];
