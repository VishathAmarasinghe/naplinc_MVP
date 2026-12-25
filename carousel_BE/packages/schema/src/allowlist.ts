/**
 * The one allow-list (visual-builder/docs/architecture.md, "HTML rules and allow-list").
 * Used by Zod on node styles, by the design prompt, the sanitiser and the converter.
 */

export type CssCategory = 'layout' | 'text' | 'surface';

const sides = (base: string) => [base, `${base}-top`, `${base}-right`, `${base}-bottom`, `${base}-left`];

const LAYOUT = [
  'display', 'position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'min-width', 'min-height',
  'max-width', 'max-height', ...sides('margin'), ...sides('padding'), 'box-sizing', 'gap', 'row-gap', 'column-gap',
  'flex', 'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'justify-content', 'align-items',
  'align-self', 'align-content', 'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row', 'order',
  'z-index', 'overflow', 'transform', 'transform-origin',
];

const TEXT = [
  'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align',
  'text-transform', 'text-decoration', 'text-wrap', 'white-space', 'overflow-wrap', 'word-break', 'color',
  'box-decoration-break',
];

const BORDER = [
  ...sides('border'), 'border-width', 'border-style', 'border-color',
  ...['top', 'right', 'bottom', 'left'].flatMap((s) => [`border-${s}-width`, `border-${s}-style`, `border-${s}-color`]),
  'border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
];

const SURFACE = ['background', 'background-color', 'background-image', ...BORDER, 'box-shadow', 'opacity', 'clip-path'];

function categories(): Record<string, CssCategory> {
  const out: Record<string, CssCategory> = {};
  for (const p of LAYOUT) out[p] = 'layout';
  for (const p of TEXT) out[p] = 'text';
  for (const p of SURFACE) out[p] = 'surface';
  return out;
}

export const ALLOW = {
  htmlTags: ['div', 'section', 'header', 'footer', 'main', 'article', 'h1', 'h2', 'h3', 'p', 'span', 'br', 'b', 'strong', 'em', 'i', 'ul', 'ol', 'li'],
  svgTags: ['svg', 'g', 'rect', 'circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'text', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'marker'],
  svgPresentationAttrs: [
    'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'fill-opacity',
    'stroke-opacity', 'font-size', 'font-family', 'font-weight', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'stop-color', 'stop-opacity',
    'marker-start', 'marker-mid', 'marker-end',
  ],
  svgGeometryAttrs: [
    'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'd', 'points', 'transform', 'viewBox',
    'preserveAspectRatio', 'offset', 'dx', 'dy', 'gradientTransform', 'gradientUnits', 'clip-path', 'id',
    'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'orient',
  ],
  dataAttrs: ['data-name', 'data-role', 'data-mark', 'data-image', 'data-focus', 'data-icon', 'data-decoration', 'data-pattern', 'data-block', 'data-fact'],
  cssProps: categories(),
  displayValues: ['block', 'inline', 'inline-block', 'flex', 'grid'],
  positionValues: ['relative', 'absolute'],
} as const;

const COLOR_PROPS = new Set([
  'color', 'background-color', 'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
]);

/** `rgba(255,255,255,0.08)`, also in the newer writing `rgb(255 255 255 / 8%)`. */
const RGBA = String.raw`rgba?\(\s*\d{1,3}(?:\s*,\s*|\s+)\d{1,3}(?:\s*,\s*|\s+)\d{1,3}(?:\s*[,/]\s*(?:\d*\.\d+|[01]|\d{1,3}%))?\s*\)`;
const RGBA_RE = new RegExp(RGBA, 'gi');
const ONE_RGBA_RE = new RegExp(`^${RGBA}$`, 'i');
/**
 * Where a see-through colour may stand (two-agent plan A11.6): the glass card, the thin light edge and the soft shadow.
 * Never on words, whose contrast must stay readable from their colour alone.
 */
const seeThrough = (prop: string) => /^(background|border|box-shadow)/.test(prop);

const UNITS = new Set(['px', '%', 'em', 'deg', 'fr']);

const FUNCTIONS = new Set([
  'var', 'calc', 'min', 'max', 'clamp', 'linear-gradient', 'radial-gradient', 'translate', 'translatex', 'translatey',
  'rotate', 'scale', 'scalex', 'scaley', 'skew', 'skewx', 'skewy', 'circle', 'ellipse', 'inset', 'polygon', 'repeat',
  'minmax', 'fit-content',
]);

const PROP_FUNCTIONS: Record<string, Set<string>> = {
  'background-image': new Set(['linear-gradient', 'radial-gradient', 'var']),
  background: new Set(['linear-gradient', 'radial-gradient', 'var']),
  'clip-path': new Set(['circle', 'ellipse', 'inset', 'polygon', 'calc']),
};

// CSS named colours (lowercase), minus `transparent` and `currentcolor`, which are allowed.
const NAMED_COLORS = new Set((
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue ' +
  'chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey ' +
  'darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray ' +
  'darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen ' +
  'fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender ' +
  'lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey ' +
  'lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
  'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen ' +
  'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange ' +
  'orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple ' +
  'rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray ' +
  'slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
).split(' '));

const TOKEN_RE = /\$[a-z][a-z0-9-]*/gi;
const VAR_RE = /var\(\s*--[a-z][a-z0-9-]*\s*\)/gi;
const SINGLE_COLOR_RE = /^(#[0-9a-f]{6}|\$[a-z][a-z0-9-]*|var\(\s*--[a-z][a-z0-9-]*\s*\)|transparent|currentcolor)$/i;

export type StyleCheck = { ok: true } | { ok: false; reason: string };

const fail = (reason: string): StyleCheck => ({ ok: false, reason });

/** Is `prop: value` allowed in a node's `style`? Tokens may appear as `$name` or `var(--name)`. */
export function isAllowedStyle(prop: string, value: string): StyleCheck {
  if (!Object.prototype.hasOwnProperty.call(ALLOW.cssProps, prop)) return fail(`property "${prop}" is not allowed`);
  if (typeof value !== 'string') return fail(`${prop}: value must be a string`);
  const v = value.trim();
  if (v === '') return fail(`${prop}: empty value`);
  const lower = v.toLowerCase();

  for (const bad of ['url(', 'javascript:', 'expression(', '@import', '\\', ';', '{', '}', '<', '>', '!important']) {
    if (lower.includes(bad)) return fail(`${prop}: "${bad}" is not allowed in values`);
  }
  if (/\d(?:vw|vh|vmin|vmax|dvh|svh|lvh|dvw|svw|lvw)\b/i.test(v)) return fail(`${prop}: viewport units (vw, vh) are not allowed`);

  if (prop === 'display' && !(ALLOW.displayValues as readonly string[]).includes(lower)) return fail(`display: "${v}" is not allowed`);
  if (prop === 'position' && !(ALLOW.positionValues as readonly string[]).includes(lower)) return fail(`position: "${v}" is not allowed`);

  if (COLOR_PROPS.has(prop) && !SINGLE_COLOR_RE.test(v) && !(seeThrough(prop) && ONE_RGBA_RE.test(v))) {
    return fail(`${prop}: colour must be a 6-digit hex, $token, var(--token), transparent or currentColor${seeThrough(prop) ? ', or rgba()' : ''}`);
  }

  // Hex colours must have 6 digits.
  for (const m of v.matchAll(/#([0-9a-z]+)/gi)) {
    if (!/^[0-9a-f]{6}$/i.test(m[1]!)) return fail(`${prop}: colour "${m[0]}" must be 6-digit hex`);
  }

  // Function names.
  const allowedFns = PROP_FUNCTIONS[prop] ?? FUNCTIONS;
  const calls = seeThrough(prop) ? lower.replace(RGBA_RE, ' ') : lower;
  for (const m of calls.matchAll(/([a-z-]+)\(/g)) {
    if (!allowedFns.has(m[1]!)) return fail(`${prop}: function "${m[1]}()" is not allowed`);
  }
  if (prop === 'background-image' && lower !== 'none' && !/^(linear|radial)-gradient\(/.test(lower)) {
    return fail('background-image: only linear or radial gradients are allowed');
  }
  if (prop === 'clip-path' && lower !== 'none' && !/^(circle|ellipse|inset|polygon)\(/.test(lower)) {
    return fail('clip-path: only basic shapes are allowed');
  }

  // Units and named colours, after removing hex colours and token references.
  const bare = (seeThrough(prop) ? v.replace(RGBA_RE, ' ') : v).replace(/#[0-9a-f]{6}/gi, ' ').replace(VAR_RE, ' ').replace(TOKEN_RE, ' ');
  for (const m of bare.matchAll(/(\d*\.?\d+)([a-z%]+)/gi)) {
    if (!UNITS.has(m[2]!.toLowerCase())) return fail(`${prop}: unit "${m[2]}" is not allowed (use px, %, em)`);
  }
  for (const m of bare.toLowerCase().matchAll(/[a-z]+/g)) {
    if (NAMED_COLORS.has(m[0])) return fail(`${prop}: named colour "${m[0]}" is not allowed (use a token or 6-digit hex)`);
  }
  return { ok: true };
}

/** Compact markdown version of the allow-list for the design prompt. */
export function allowlistForPrompt(): string {
  const byCat = (c: CssCategory) => Object.entries(ALLOW.cssProps).filter(([, k]) => k === c).map(([p]) => p).join(', ');
  return [
    '## Allowed markup',
    `- HTML tags: ${ALLOW.htmlTags.join(', ')}`,
    `- SVG tags: ${ALLOW.svgTags.join(', ')}`,
    `- SVG presentation attributes: ${ALLOW.svgPresentationAttrs.join(', ')}`,
    `- SVG geometry attributes: ${ALLOW.svgGeometryAttrs.join(', ')} (id inside defs only)`,
    `- Data attributes: ${ALLOW.dataAttrs.join(', ')}`,
    '## Allowed CSS (inline style only)',
    `- Layout: ${byCat('layout')}`,
    `- Text: ${byCat('text')}`,
    `- Surface: ${byCat('surface')}`,
    `- display: ${ALLOW.displayValues.join(', ')}; position: ${ALLOW.positionValues.join(', ')}`,
    '- Colours: var(--token) or 6-digit hex. Lengths: px, %, em, or unitless line-height. background-image: linear or radial gradients only. clip-path: basic shapes only.',
    '- Forbidden: url(), vw/vh, position: fixed, filter, mix-blend-mode, animations, transitions, class, event handlers.',
  ].join('\n');
}

/**
 * The short allow-list for the design prompt (SYSTEM-CHANGES §3): tags, SVG and CSS properties, one line each, no prose.
 * The sanitiser enforces the details, so the craft rules are not buried under them.
 */
export function allowlistShortForPrompt(): string {
  const props = Object.keys(ALLOW.cssProps).map((p) => (p === 'display' ? `display(${ALLOW.displayValues.join('|')})` : p === 'position' ? `position(${ALLOW.positionValues.join('|')})` : p));
  return [
    '## Allowed markup (code removes anything else)',
    `- Tags: ${ALLOW.htmlTags.join(', ')}; attributes ${ALLOW.dataAttrs.join(', ')} and style`,
    `- SVG: ${ALLOW.svgTags.join(', ')}; presentation and geometry attributes (id inside defs only)`,
    `- CSS: ${props.join(', ')}`,
  ].join('\n');
}
