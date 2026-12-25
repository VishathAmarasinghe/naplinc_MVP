import { DECORATIONS, type Decoration } from './decorations.ts';

/** Shapes and lines to build a post from. Like the decorations: one path each, drawn here, so that it takes one colour, gradient or pattern. */

export const SHAPE_GROUPS = ['Basic', 'Polygons', 'Stars', 'Arrows', 'Flowchart', 'Speech bubbles', 'Banners', 'Blobs', 'Marks'] as const;
export type ShapeGroup = (typeof SHAPE_GROUPS)[number];
export type Shape = Omit<Decoration, 'group' | 'line'> & { group: ShapeGroup };

const n = (v: number) => String(Math.round(v * 10) / 10 + 0);
const at = (cx: number, cy: number, r: number, deg: number) => { const a = (deg * Math.PI) / 180; return `${n(cx + r * Math.sin(a))} ${n(cy - r * Math.cos(a))}`; };
const s = (group: ShapeGroup) => (slug: string, name: string, w: number, h: number, d: string): Shape => ({ slug, name, group, w, h, d });
const poly = (sides: number, first = 0) => `M${Array.from({ length: sides }, (_, i) => at(200, 200, 200, first + (i * 360) / sides)).join('L')}Z`;
const star = (points: number, inner: number, first = 0) => `M${Array.from({ length: points * 2 }, (_, i) => at(200, 200, i % 2 ? inner : 200, first + (i * 180) / points)).join('L')}Z`;
/** A box with round corners; `r` from the top left, clockwise. */
const box = (x: number, y: number, w: number, h: number, r: number | [number, number, number, number]) => {
  const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r;
  const arc = (q: number, dx: number, dy: number) => (q ? `a${q} ${q} 0 0 1 ${dx * q} ${dy * q}` : '');
  return `M${x + a} ${y}H${x + w - b}${arc(b, 1, 1)}V${y + h - c}${arc(c, -1, 1)}H${x + d}${arc(d, -1, -1)}V${y + a}${arc(a, 1, -1)}Z`;
};
const circle = (cx: number, cy: number, r: number) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 1 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-2 * r)} 0Z`;

const basic = s('Basic'), polygon = s('Polygons'), stars = s('Stars'), arrow = s('Arrows'), flow = s('Flowchart'), bubble = s('Speech bubbles'), banner = s('Banners'), mark = s('Marks');

const OWN: Shape[] = [
  basic('square', 'Square', 400, 400, 'M0 0H400V400H0Z'),
  basic('square-round', 'Square, round corners', 400, 400, box(0, 0, 400, 400, 56)),
  basic('disc', 'Circle', 400, 400, circle(200, 200, 200)),
  basic('ellipse', 'Ellipse', 480, 300, 'M0 150a240 150 0 1 1 480 0a240 150 0 1 1 -480 0Z'),
  basic('capsule', 'Pill', 480, 180, box(0, 0, 480, 180, 90)),
  basic('half', 'Half circle', 400, 200, 'M0 200A200 200 0 0 1 400 200Z'),
  basic('quarter-circle', 'Quarter circle', 400, 400, 'M0 0A400 400 0 0 1 400 400H0Z'),
  basic('arch-shape', 'Arch', 400, 520, 'M0 520V200A200 200 0 0 1 400 200V520Z'),
  basic('drop', 'Drop', 360, 440, 'M180 0C250 100 360 180 360 270A180 170 0 0 1 0 270C0 180 110 100 180 0Z'),
  basic('leaf-shape', 'Leaf', 400, 400, 'M0 0H200A200 200 0 0 1 400 200V400H200A200 200 0 0 1 0 200Z'),
  basic('one-corner', 'One round corner', 400, 400, box(0, 0, 400, 400, [0, 160, 0, 0])),

  polygon('triangle-up', 'Triangle', 400, 346, 'M200 0L400 346H0Z'),
  polygon('triangle-right-angle', 'Right triangle', 400, 400, 'M0 0L400 400H0Z'),
  polygon('diamond-shape', 'Diamond', 400, 400, 'M200 0L400 200L200 400L0 200Z'),
  polygon('pentagon', 'Pentagon', 400, 400, poly(5)),
  polygon('hexagon-shape', 'Hexagon', 400, 346, 'M100 0H300L400 173L300 346H100L0 173Z'),
  polygon('octagon', 'Octagon', 400, 400, 'M117 0H283L400 117V283L283 400H117L0 283V117Z'),
  polygon('trapezoid', 'Trapezoid', 480, 280, 'M90 0H390L480 280H0Z'),
  polygon('parallelogram', 'Parallelogram', 480, 260, 'M100 0H480L380 260H0Z'),

  stars('star-4', 'Star, 4 points', 400, 400, star(4, 78)),
  stars('star-5', 'Star, 5 points', 400, 400, star(5, 82)),
  stars('star-5-round', 'Star, wide', 400, 400, star(5, 118)),
  stars('star-6', 'Star, 6 points', 400, 400, star(6, 116)),
  stars('star-8', 'Star, 8 points', 400, 400, star(8, 140)),
  stars('star-12', 'Star, 12 points', 400, 400, star(12, 160)),
  stars('sunburst', 'Sunburst', 400, 400, star(20, 150)),
  stars('sparkle', 'Sparkle', 400, 400, 'M200 0Q218 182 400 200Q218 218 200 400Q182 218 0 200Q182 182 200 0Z'),
  stars('seal-shape', 'Seal', 400, 400, star(28, 180)),

  arrow('arrow-right', 'Arrow right', 480, 280, 'M0 84H280V0L480 140L280 280V196H0Z'),
  arrow('arrow-left', 'Arrow left', 480, 280, 'M480 84H200V0L0 140L200 280V196H480Z'),
  arrow('arrow-up', 'Arrow up', 280, 480, 'M84 480V200H0L140 0L280 200H196V480Z'),
  arrow('arrow-down', 'Arrow down', 280, 480, 'M84 0V280H0L140 480L280 280H196V0Z'),
  arrow('arrow-both', 'Arrow both ways', 560, 260, 'M0 130L160 0V78H400V0L560 130L400 260V182H160V260Z'),
  arrow('arrow-bent', 'Bent arrow', 440, 400, 'M0 400V200A120 120 0 0 1 120 80H270V0L440 130L270 260V180H130A30 30 0 0 0 100 210V400Z'),
  arrow('arrow-u-turn', 'U-turn arrow', 440, 420, 'M0 420V180A170 170 0 0 1 340 180V230H440L290 420L140 230H240V180A70 70 0 0 0 100 180V420Z'),
  arrow('chevron-right', 'Chevron', 300, 400, 'M0 0H130L300 200L130 400H0L170 200Z'),
  arrow('step-first', 'Step, first', 480, 200, 'M0 0H400L480 100L400 200H0Z'),
  arrow('step-next', 'Step, next', 480, 200, 'M0 0H400L480 100L400 200H0L80 100Z'),

  flow('process', 'Step', 480, 240, box(0, 0, 480, 240, 12)),
  flow('decision', 'Decision', 480, 320, 'M240 0L480 160L240 320L0 160Z'),
  flow('terminal', 'Start or end', 480, 200, box(0, 0, 480, 200, 100)),
  flow('data', 'Input or output', 480, 240, 'M80 0H480L400 240H0Z'),
  flow('document', 'Document', 480, 300, 'M0 0H480V250C360 190 300 340 140 290C80 272 40 262 0 280Z'),
  flow('database', 'Database', 360, 420, 'M0 60A180 60 0 0 1 360 60V360A180 60 0 0 1 0 360Z'),
  flow('manual', 'By hand', 480, 240, 'M0 0H480L400 240H80Z'),
  flow('preparation', 'Preparation', 480, 240, 'M80 0H400L480 120L400 240H80L0 120Z'),

  bubble('bubble-round', 'Bubble, round corners', 480, 380, 'M48 0H432A48 48 0 0 1 480 48V252A48 48 0 0 1 432 300H200L100 380V300H48A48 48 0 0 1 0 252V48A48 48 0 0 1 48 0Z'),
  bubble('bubble-square', 'Bubble, square', 480, 380, 'M0 0H480V300H200L110 380V300H0Z'),
  bubble('bubble-oval', 'Bubble, oval', 480, 400, 'M240 0C373 0 480 74 480 165S373 330 240 330C222 330 205 329 188 326C160 360 120 386 70 400C92 372 102 340 100 300C39 270 0 221 0 165C0 74 107 0 240 0Z'),
  bubble('bubble-right', 'Bubble, tail right', 480, 380, 'M48 0H432A48 48 0 0 1 480 48V252A48 48 0 0 1 432 300H380V380L280 300H48A48 48 0 0 1 0 252V48A48 48 0 0 1 48 0Z'),
  bubble('bubble-chat', 'Chat message', 480, 240, box(0, 0, 480, 240, [60, 60, 60, 0])),
  bubble('bubble-chat-own', 'Chat answer', 480, 240, box(0, 0, 480, 240, [60, 60, 0, 60])),
  bubble('bubble-thought', 'Thought', 480, 420, `M110 300A100 100 0 0 1 80 110A125 125 0 0 1 300 60A110 110 0 0 1 430 190A80 80 0 0 1 380 300Z${circle(130, 350, 28)}${circle(78, 402, 16)}`),
  bubble('bubble-shout', 'Shout', 440, 420, 'M220 0L262 78L340 26L340 118L436 116L374 186L440 240L350 256L372 344L284 298L236 372L196 300L70 420L122 284L24 296L84 224L0 170L92 154L62 62L156 104Z'),

  banner('ribbon', 'Ribbon', 560, 160, 'M0 0H560L510 80L560 160H0L50 80Z'),
  banner('flag', 'Flag', 480, 180, 'M0 0H480L420 90L480 180H0Z'),
  banner('bookmark', 'Bookmark', 240, 420, 'M0 0H240V420L120 330L0 420Z'),
  banner('tag', 'Price tag', 480, 220, `M110 0H440A40 40 0 0 1 480 40V180A40 40 0 0 1 440 220H110L0 110ZM118 88a22 22 0 1 0 0 44a22 22 0 1 0 0 -44Z`),
  banner('ticket', 'Ticket', 520, 240, 'M0 0H520V80A40 40 0 0 0 520 160V240H0V160A40 40 0 0 0 0 80Z'),
  banner('banner-wave', 'Waving banner', 560, 200, 'M0 40C140 -40 280 100 560 20V160C280 240 140 100 0 180Z'),
  banner('shield', 'Shield', 360, 440, 'M180 0C230 40 300 60 360 60V220C360 330 280 400 180 440C80 400 0 330 0 220V60C60 60 130 40 180 0Z'),
  banner('folder', 'Tab', 480, 320, 'M0 40A40 40 0 0 1 40 0H190A40 40 0 0 1 226 24L240 56H440A40 40 0 0 1 480 96V280A40 40 0 0 1 440 320H40A40 40 0 0 1 0 280Z'),

  mark('check', 'Tick', 440, 340, 'M0 180L62 118L160 214L378 0L440 62L160 340Z'),
  mark('cross-mark', 'Cross', 360, 360, 'M62 0L180 118L298 0L360 62L242 180L360 298L298 360L180 242L62 360L0 298L118 180L0 62Z'),
  mark('minus', 'Minus', 360, 90, box(0, 0, 360, 90, 14)),
  mark('exclamation', 'Exclamation mark', 120, 420, `M10 0H110L92 280H28Z${circle(60, 366, 54)}`),
  mark('pin', 'Map pin', 320, 440, 'M160 0A160 160 0 0 1 320 160C320 270 210 360 160 440C110 360 0 270 0 160A160 160 0 0 1 160 0ZM160 98a62 62 0 1 0 0 124a62 62 0 1 0 0 -124Z'),
  mark('moon', 'Moon', 360, 400, 'M250 0A200 200 0 1 0 360 300A170 170 0 0 1 250 0Z'),
];
/** Of the decorations, those that are shapes to work with too. */
const taken = (from: Decoration['group'], group: ShapeGroup): Shape[] => DECORATIONS.filter((d) => d.group === from && !d.line && d.w < 1080).map(({ slug, name, w, h, d }) => ({ slug, name, group, w, h, d }));
export const SHAPES: Shape[] = [...OWN, ...taken('Blobs', 'Blobs'), ...taken('Marks', 'Marks')];

// ── Lines ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
export type LineStyle = (typeof LINE_STYLES)[number];
/** The dashes of a line this thick. Dots are dashes without a length, made round by the ends of the line. */
export const dashesOf = (style: LineStyle, width: number): string | undefined => (style === 'dashed' ? `${n(width * 3)} ${n(width * 2.4)}` : style === 'dotted' ? `0 ${n(width * 2.2)}` : undefined);
export function lineStyleOf(dashes: string | undefined): LineStyle {
  if (!dashes || dashes === 'none') return 'solid';
  return parseFloat(dashes) === 0 ? 'dotted' : 'dashed';
}

export const LINE_ENDS = ['arrow', 'dot', 'square'] as const;
export type LineEnd = (typeof LINE_ENDS)[number];
/** How a straight line looks. It gets longer without its ends changing. */
export type LineLook = { width: number; style: LineStyle; start: LineEnd | null; end: LineEnd | null };
export type ReadyLine = { slug: string; name: string; look: LineLook };
const l = (slug: string, name: string, look: Partial<LineLook> = {}): ReadyLine => ({ slug, name, look: { width: 6, style: 'solid', start: null, end: null, ...look } });
export const LINES: ReadyLine[] = [
  l('line', 'Straight line'),
  l('line-dashed', 'Dashed line', { style: 'dashed' }),
  l('line-dotted', 'Dotted line', { style: 'dotted' }),
  l('line-arrow', 'Line with an arrow', { end: 'arrow' }),
  l('line-arrow-dashed', 'Dashed line with an arrow', { style: 'dashed', end: 'arrow' }),
  l('line-arrows', 'Line with two arrows', { start: 'arrow', end: 'arrow' }),
  l('line-dots', 'Line with dots at the ends', { start: 'dot', end: 'dot' }),
  l('line-squares', 'Line with squares at the ends', { start: 'square', end: 'square' }),
  l('line-dot-arrow', 'Line from a dot to an arrow', { start: 'dot', end: 'arrow' }),
];
/** Lines that are drawn as they are; they grow as a whole. */
export const CURVES: (Omit<Decoration, 'group'> & { line: number })[] = [
  { slug: 'curve', name: 'Curved line', w: 480, h: 160, line: 6, d: 'M6 154C120 -40 360 -40 474 154' },
  { slug: 'curve-arrow', name: 'Curved arrow', w: 480, h: 170, line: 6, d: 'M6 160C120 -30 340 -30 460 130M462 92L462 132L424 124' },
  { slug: 'wave', name: 'Wavy line', w: 480, h: 60, line: 6, d: 'M6 30Q45 -12 84 30T162 30T240 30T318 30T396 30T474 30' },
  { slug: 'zigzag', name: 'Zigzag line', w: 480, h: 60, line: 6, d: 'M6 52L58 8L110 52L162 8L214 52L266 8L318 52L370 8L422 52L474 8' },
  { slug: 'elbow', name: 'Arrow with a corner', w: 480, h: 240, line: 6, d: 'M6 10H240V220H472M452 202L474 220L452 238' },
];
