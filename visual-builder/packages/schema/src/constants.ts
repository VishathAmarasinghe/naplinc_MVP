/** Fixed values from docs/architecture.md. Import these; never retype them. */
export const CANVAS = { w: 1080, h: 1350 } as const;
export const MARGIN = 64;
export const MIN_BODY_PX = 22;
export const MIN_CONTRAST = 4.5;
export const MAX_PAGES = 8;
export const MAX_ELEMENTS_PER_PAGE = 400;
export const MAX_HTML_BYTES = 61440;
export const MAX_NAME = 40;
export const UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
export const PREVIEW_MAX_PX = 2160;
export const ZOOM_RANGE = [1, 4] as const;
export const FILTER_RANGE = [0, 200] as const;
export const MAX_FIX_ROUNDS = 2;
export const MODEL_RETRIES = 2;
export const MODEL_TIMEOUT_MS = 60000;
export const FETCH_TIMEOUT_MS = 10000;
export const FETCH_MAX_BYTES = 2 * 1024 * 1024;
export const COST_CAP_USD = { single: 1.0, carousel: 2.5 } as const;
export const PIXEL_DIFF_MAX_PERCENT = 0.1;
export const REVIEW_MIN_SCORE = 3;
export const REVIEW_MIN_AVG = 3.5;

export const BLOCK_NAMES = [
  'bigStat', 'dotGrid', 'ring', 'compare', 'barChart',
  'timeline', 'numberedList', 'beforeAfter', 'tree', 'twoColumnBrief',
] as const;

export const NODE_ROLES = [
  'headline', 'title', 'subtitle', 'body', 'caption', 'label', 'number', 'source', 'brand', 'decoration', 'group',
] as const;

/** Chat agent loop limits, per chat message. */
export const AGENT_MAX_STEPS = 8;
export const AGENT_MAX_SCREENSHOTS = 4;
/** Screenshots kept as images in the agent's conversation; older ones become a short note. */
export const AGENT_KEEP_IMAGES = 2;
/** Design review (spec 04b): fix rounds after a failed review, and extra tool calls per round. */
export const AGENT_MAX_POLISH_ROUNDS = 2;
export const AGENT_POLISH_STEPS = 4;

/** Generation prompts v3 (vb-prompts-v3/SYSTEM-CHANGES.md). */
export const STRATEGIES = ['sequence', 'grouping', 'ranking', 'mapping', 'data', 'contrast', 'example', 'story', 'metaphor'] as const;
export const CONTENT_SHAPES = ['list', 'steps', 'single-number', 'comparison', 'opinion', 'story', 'news', 'framework', 'other'] as const;
export const ARCHETYPES = ['timeline', 'grid', 'stacked-list', 'split', 'big-statement', 'big-number', 'map', 'chart', 'photo-led'] as const;
export type Archetype = (typeof ARCHETYPES)[number];
/** The text roles the design prompt asks for (`data-role`); same role, same size and weight. */
export const TEXT_ROLES = ['headline', 'title', 'body', 'label'] as const;
export const PLATFORM_DEFAULT = 'linkedin';
export const HEADLINE_MAX_WORDS = 10;
export const HEADLINE_MAX_CHARS = 70;
export const HOOK_MAX_CHARS = 60;
export const LAYOUT_PLAN_MAX_CHARS = 1200;
export const FOOTER_NOTE_MAX_WORDS = 5;
export const FOOTER_NOTE_MAX_CHARS = 32;
/** The footer zone, below the usable area: y 1206–1286 (code draws the footer there). */
export const FOOTER_ZONE = { top: 1206, bottom: 1286 } as const;
export const USABLE_AREA = { left: 64, right: 1016, top: 64, bottom: 1206 } as const;
/** Composition checks (SYSTEM-CHANGES §4): the lowest group ends within this of the footer zone; no gap between groups over it. */
export const FILL_MAX_GAP = 96;
export const LARGEST_GAP_MAX = 96;
/** Big statement: the space above and below it may differ by at most this share of the larger one. */
export const BIG_STATEMENT_BALANCE = 0.25;
/** The headline is at least this many times the largest body size. */
export const TYPE_RATIO_MIN = 2.5;
