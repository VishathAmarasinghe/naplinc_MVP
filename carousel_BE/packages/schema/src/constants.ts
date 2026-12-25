/** Fixed values from visual-builder/docs/architecture.md. Import these; never retype them. */
export const CANVAS = { w: 1080, h: 1350 } as const;
export const MARGIN = 64;
export const MIN_BODY_PX = 22;
export const MIN_CONTRAST = 4.5;
/** Slides of a carousel. */
export const MIN_SLIDES = 4;
export const DEFAULT_SLIDES = 7;
export const MAX_PAGES = 10;
export const MAX_ELEMENTS_PER_PAGE = 400;
export const MAX_HTML_BYTES = 61440;
export const MAX_NAME = 40;
export const UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
export const PREVIEW_MAX_PX = 2160;
export const ZOOM_RANGE = [1, 4] as const;
export const FILTER_RANGE = [0, 200] as const;
export const MODEL_RETRIES = 2;
export const MODEL_TIMEOUT_MS = 60000;
/** A step with its own, longer timeout (models.json `timeoutMs`) retries a timeout this many times: a second long wait rarely helps (vb4 P1.3). */
export const LONG_STEP_TIMEOUT_RETRIES = 1;
/** A lost connection costs nothing, so it is waited out this long: in the paid run of 2026-12-24 two minutes without network cost three slides their drawing. */
export const LOST_CONNECTION_WAIT_MS = 3 * 60_000;
export const FETCH_TIMEOUT_MS = 10000;
export const FETCH_MAX_BYTES = 2 * 1024 * 1024;
/** Reports and studies on the web are often long PDFs. At most FILE_MAX_BYTES, which holds for every document. */
export const FETCH_PDF_MAX_BYTES = 10 * 1024 * 1024;
export const FETCH_PDF_MAX_PAGES = 300;
export const FETCH_PDF_TIMEOUT_MS = 30000;
/** The text kept of one page or file; what comes after it is cut, and the source says so. */
export const SOURCE_MAX_CHARS = 60_000;
/** Documents the user uploads as a source: PDF, plain text or Markdown. */
export const FILE_MAX_BYTES = 10 * 1024 * 1024;
export const FILE_MAX_PAGES = 100;
export const FILES_PER_RUN = 5;
/** A message to the agents. The first one of a carousel may be a page of notes. */
export const MESSAGE_MAX = 12_000;
/** The hard stop of one run, and of one chat message. */
export const COST_CAP_USD = 1.0;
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
/** Skills whose moodboards stay in view in a two-agent conversation, the last ones loaded; counted apart from the screenshots. */
export const TEAM_KEEP_BOARDS = 2;
/** Design review (spec 04b): fix rounds after a failed review, and extra tool calls per round. */
export const AGENT_MAX_POLISH_ROUNDS = 2;
export const AGENT_POLISH_STEPS = 4;

/** Generation prompts v3 (vb-prompts-v3/SYSTEM-CHANGES.md). */
export const STRATEGIES = ['sequence', 'grouping', 'ranking', 'mapping', 'data', 'contrast', 'example', 'story', 'metaphor'] as const;
export const CONTENT_SHAPES = ['list', 'steps', 'single-number', 'comparison', 'opinion', 'story', 'news', 'framework', 'other'] as const;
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
/** The same for the design agent's pages (owner, 2026-12-22): the lower part of the page is used. It was 48, and words were pushed onto the lower edge of their box to reach it (paid run C2, 2026-12-24). */
export const TEAM_FILL_MAX_GAP = 72;
export const LARGEST_GAP_MAX = 96;
/** Big statement: the space above and below it may differ by at most this share of the larger one. */
export const BIG_STATEMENT_BALANCE = 0.25;
/**
 * Content bands (vb4 P1.1): an empty run between bands over LARGEST_GAP_MAX is an error on generation; on edits it is a
 * warning up to this share of the usable height (343px), and an error above it.
 */
export const LARGEST_GAP_ERROR_SHARE = 0.3;
export const LARGEST_GAP_ERROR_PX = Math.round(LARGEST_GAP_ERROR_SHARE * (USABLE_AREA.bottom - USABLE_AREA.top));
/** Layouts with one focal element: the space around it is balanced, not capped, and fill does not apply. */
export const BALANCED_LAYOUTS = ['hero-number', 'type-poster'] as const;
/** A drawn box this thin (a rule, rail or connector) is a line, not content. */
export const THIN_LINE_PX = 12;
/** From this many bare lines on, a drawing shows writing nobody wrote (checkBareLines). */
export const BARE_LINES_MIN = 3;
/** A panel (own background or border) taller than this counts as content only where its content is, and is checked for hollowness. */
export const PANEL_MIN_H = 200;
/** An SVG rectangle taller than PANEL_MIN_H and at least this wide is a card drawn in SVG: it counts only where its content is (vb4 P3.2). */
export const SVG_CARD_MIN_W = Math.round(0.6 * (USABLE_AREA.right - USABLE_AREA.left));
/** Hollow panel (vb4 P1.2): content covers at least this share of the panel's inner height … */
export const HOLLOW_MIN_COVER = 0.55;
/** … and leaves no empty run inside it over this. */
export const HOLLOW_MAX_RUN = 120;
/** The headline is at least this many times the largest body size. */
export const TYPE_RATIO_MIN = 2.5;

/**
 * Composition families (vb4 PLAN P0.4): the blind score sheet labels every concept with one, and v4 concepts choose one as
 * their direction. Distinctness = how many different families the concepts of one run use.
 */
export const COMPOSITION_FAMILIES = [
  'type-poster', 'hero-number', 'split', 'timeline-path', 'grid', 'stacked-rows', 'diagram', 'image-led', 'annotated-object', 'editorial', 'other',
] as const;
export type CompositionFamily = (typeof COMPOSITION_FAMILIES)[number];
/** What kind of post a direction makes (two-agent plan A12). */
export const POST_TYPES = ['statement', 'explainer', 'comparison', 'proof', 'guide'] as const;
export type PostType = (typeof POST_TYPES)[number];
/** How a direction's background is built (two-agent plan): the three directions of a post use three different ones. */
export const BACKGROUND_KINDS = ['flat', 'tonal-gradient', 'light', 'colour-field', 'texture', 'topic-shape', 'stage', 'picture'] as const;
export type BackgroundKind = (typeof BACKGROUND_KINDS)[number];
export const CONCEPT_MATERIALS = ['type', 'icons', 'diagram', 'image', 'number'] as const;
export type ConceptMaterial = (typeof CONCEPT_MATERIALS)[number];
/** Icons in a generated page (vb4 P3.1): any size in this range, from a small marker to the page's hero. */
export const ICON_SIZE_RANGE = [32, 480] as const;
/** Icon search results the converter may choose from, so two meanings on a page do not end up as the same icon. */
export const ICON_CANDIDATES = 3;
/** Generated images: at most this many per carousel, "three more" included; each also counts against the cost cap. */
export const MAX_GENERATED_IMAGES = 3;
export const IMAGE_ASPECTS = ['square', 'portrait', 'landscape'] as const;
export type ImageAspect = (typeof IMAGE_ASPECTS)[number];
/** Pixels asked of the image model per aspect. */
export const IMAGE_SIZES: Record<ImageAspect, `${number}x${number}`> = { square: '1024x1024', portrait: '1024x1536', landscape: '1536x1024' };
export const IMAGE_PROMPT_MAX_CHARS = 1200;
/** Concepts per make_concepts call . */
export const CONCEPT_COUNT = 3;
/** A concept's ASCII wireframe: at most this many lines of at most WIREFRAME_MAX_COLS characters (longer is clipped). */
export const WIREFRAME_MAX_LINES = 14;
export const WIREFRAME_MAX_COLS = 40;
export const COMPOSITION_FAMILY_NOTES: Record<CompositionFamily, string> = {
  'type-poster': 'Type only: a statement set large, no panels or cards.',
  'hero-number': 'One huge number carries the page; everything else is small.',
  split: 'Two halves set against each other: before/after, this/that, left/right.',
  'timeline-path': 'Items placed along a line, path or sequence of steps.',
  grid: 'Items in a grid of equal cells (2×2, 3×2 and so on).',
  'stacked-rows': 'Items stacked top to bottom as rows, cards or a list.',
  diagram: 'A drawn diagram: flow with arrows, cycle, tree, Venn, matrix or chart.',
  'image-led': 'A photo or illustration takes most of the page; text sits on or beside it.',
  'annotated-object': 'One icon or image in the centre with labels or callouts around it.',
  editorial: 'Magazine layout: columns, a pull quote, a deck under the headline.',
  other: 'None of the above (say what in the note).',
};
