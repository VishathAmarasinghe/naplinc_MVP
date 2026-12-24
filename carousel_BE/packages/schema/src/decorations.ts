/** Drawings to put on a slide: one path each, so that it takes one colour, gradient or pattern, and a line of its own. */

export type Decoration = {
  slug: string; name: string; group: 'Shapes' | 'Blobs' | 'Lines' | 'Dots' | 'Marks';
  /** The size it is put on a slide with; the path is drawn in these units. */
  w: number; h: number; d: string;
  /** Drawn as a line of this width, without a filling. */
  line?: number;
};

const n = (v: number) => String(Math.round(v * 10) / 10 + 0);
const at = (cx: number, cy: number, r: number, deg: number) => { const a = (deg * Math.PI) / 180; return `${n(cx + r * Math.sin(a))} ${n(cy - r * Math.cos(a))}`; };
const circle = (cx: number, cy: number, r: number) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
/** The same circle the other way round: a hole in one drawn around it. */
const hole = (cx: number, cy: number, r: number) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 1 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-2 * r)} 0Z`;
const star = (points: number, outer: number, inner: number) => `M${Array.from({ length: points * 2 }, (_, i) => at(200, 200, i % 2 ? inner : outer, (i * 180) / points)).join('L')}Z`;
const dots = (cols: number, rows: number, gap: number, r: (c: number, row: number) => number) => Array.from({ length: cols * rows }, (_, i) => { const [c, row] = [i % cols, Math.floor(i / cols)]; const size = r(c, row); return size > 0 ? circle(gap / 2 + c * gap, gap / 2 + row * gap, size) : ''; }).join('');
const rays = (count: number, from: number, to: number) => Array.from({ length: count }, (_, i) => `M${at(200, 200, from, (i * 360) / count)}L${at(200, 200, to, (i * 360) / count)}`).join('');
/** A closed soft outline through points at these distances from the middle. */
function blob(radii: number[]): string {
  const step = 360 / radii.length;
  const pts = radii.map((r, i) => at(200, 200, r, i * step).split(' ').map(Number) as [number, number]);
  const get = (i: number) => pts[(i + pts.length) % pts.length]!;
  return `M${pts[0]!.map(n).join(' ')}${pts.map((p, i) => { const [a, b, c] = [get(i - 1), get(i + 1), get(i + 2)]; return `C${n(p[0] + (b[0] - a[0]) / 6)} ${n(p[1] + (b[1] - a[1]) / 6)} ${n(b[0] - (c[0] - p[0]) / 6)} ${n(b[1] - (c[1] - p[1]) / 6)} ${b.map(n).join(' ')}`; }).join('')}Z`;
}
const wave = (width: number, height: number, count: number, y = height / 2) => { const half = width / count / 2; return `M0 ${n(y)}${Array.from({ length: count * 2 }, (_, i) => `q${n(half / 2)} ${n(i % 2 ? height * 0.9 : -height * 0.9)} ${n(half)} 0`).join('')}`; };

export const DECORATIONS: Decoration[] = [
  { slug: 'ring', name: 'Ring', group: 'Shapes', w: 400, h: 400, d: circle(200, 200, 200) + hole(200, 200, 150) },
  { slug: 'half-circle', name: 'Half circle', group: 'Shapes', w: 400, h: 200, d: 'M0 200A200 200 0 0 1 400 200Z' },
  { slug: 'blob-soft', name: 'Soft blob', group: 'Blobs', w: 400, h: 400, d: blob([190, 160, 195, 150, 185, 165]) },
  { slug: 'spark', name: 'Spark', group: 'Marks', w: 400, h: 400, d: 'M200 0Q200 200 400 200Q200 200 200 400Q200 200 0 200Q200 200 200 0Z' },
  { slug: 'arrow-curved', name: 'Curved arrow', group: 'Lines', w: 400, h: 260, line: 14, d: 'M16 30C60 200 200 260 376 170M306 140L380 168L336 236' },
  { slug: 'dot-grid', name: 'Dot grid', group: 'Dots', w: 300, h: 300, d: dots(6, 6, 50, () => 8) },
  { slug: 'wave-line', name: 'Wavy line', group: 'Lines', w: 640, h: 80, line: 12, d: wave(640, 80, 5) },
  { slug: 'burst', name: 'Burst', group: 'Marks', w: 400, h: 400, d: star(16, 200, 150) },

  { slug: 'disc', name: 'Disc', group: 'Shapes', w: 400, h: 400, d: circle(200, 200, 200) },
  { slug: 'quarter', name: 'Quarter circle', group: 'Shapes', w: 400, h: 400, d: 'M0 0H400A400 400 0 0 1 0 400Z' },
  { slug: 'arch', name: 'Arch', group: 'Shapes', w: 400, h: 520, d: 'M0 520V200A200 200 0 0 1 400 200V520Z' },
  { slug: 'rainbow', name: 'Rainbow', group: 'Shapes', w: 400, h: 200, d: [200, 140, 80].map((r) => `M${200 - r} 200A${r} ${r} 0 0 1 ${200 + r} 200H${200 + r - 32}A${r - 32} ${r - 32} 0 0 0 ${200 - r + 32} 200Z`).join('') },
  { slug: 'pill', name: 'Pill', group: 'Shapes', w: 480, h: 180, d: 'M90 0H390A90 90 0 0 1 390 180H90A90 90 0 0 1 90 0Z' },
  { slug: 'triangle', name: 'Triangle', group: 'Shapes', w: 400, h: 346, d: 'M200 0L400 346H0Z' },
  { slug: 'diamond', name: 'Diamond', group: 'Shapes', w: 400, h: 400, d: 'M200 0L400 200L200 400L0 200Z' },
  { slug: 'hexagon', name: 'Hexagon', group: 'Shapes', w: 400, h: 346, d: 'M100 0H300L400 173L300 346H100L0 173Z' },
  { slug: 'leaf', name: 'Leaf', group: 'Shapes', w: 400, h: 400, d: 'M0 0H200A200 200 0 0 1 400 200V400H200A200 200 0 0 1 0 200Z' },
  { slug: 'corner', name: 'Corner', group: 'Shapes', w: 400, h: 400, d: 'M0 0H400V60H60V400H0Z' },
  { slug: 'blob-wide', name: 'Wide blob', group: 'Blobs', w: 400, h: 400, d: blob([120, 175, 198, 150, 110, 165, 195, 160]) },
  { slug: 'blob-lively', name: 'Lively blob', group: 'Blobs', w: 400, h: 400, d: blob([195, 130, 190, 140, 180, 125, 198, 150]) },
  { slug: 'blob-pebble', name: 'Pebble', group: 'Blobs', w: 400, h: 400, d: blob([150, 195, 180, 145, 190]) },
  { slug: 'flower', name: 'Flower', group: 'Blobs', w: 400, h: 400, d: blob(Array.from({ length: 16 }, (_, i) => (i % 2 ? 140 : 198))) },
  { slug: 'cloud', name: 'Cloud', group: 'Blobs', w: 480, h: 280, d: 'M110 280A100 100 0 0 1 100 82A140 140 0 0 1 356 92A95 95 0 0 1 380 280Z' },
  { slug: 'hill', name: 'Hill', group: 'Blobs', w: 1080, h: 260, d: 'M0 260V150C180 20 340 0 540 90S900 220 1080 80V260Z' },
  { slug: 'arrow-straight', name: 'Straight arrow', group: 'Lines', w: 400, h: 120, line: 14, d: 'M10 60H384M330 12L386 60L330 108' },
  { slug: 'arrow-loop', name: 'Loop arrow', group: 'Lines', w: 440, h: 260, line: 12, d: 'M14 170C110 250 270 210 270 110C270 20 160 20 160 110C160 220 300 240 418 150M352 142L424 146L408 216' },
  { slug: 'zigzag-line', name: 'Zigzag line', group: 'Lines', w: 480, h: 80, line: 12, d: 'M8 66L66 14L124 66L182 14L240 66L298 14L356 66L414 14L472 66' },
  { slug: 'underline', name: 'Pen stroke', group: 'Lines', w: 480, h: 70, line: 12, d: 'M10 40C130 10 330 6 470 26C340 26 220 36 130 60' },
  { slug: 'squiggle', name: 'Squiggle', group: 'Lines', w: 400, h: 200, line: 14, d: 'M14 120C60 0 120 20 110 100S150 200 200 100S290 20 290 100S340 180 386 80' },
  { slug: 'spiral', name: 'Spiral', group: 'Lines', w: 400, h: 400, line: 12, d: 'M200 200a20 20 0 0 1 40 0a50 50 0 0 1 -100 0a80 80 0 0 1 160 0a110 110 0 0 1 -220 0a140 140 0 0 1 280 0a165 165 0 0 1 -165 165' },
  { slug: 'circle-line', name: 'Drawn circle', group: 'Lines', w: 480, h: 260, line: 10, d: 'M300 24C140 -10 14 60 14 140S150 252 280 246S470 190 464 112S340 6 200 26' },
  { slug: 'rays', name: 'Rays', group: 'Lines', w: 400, h: 400, line: 12, d: rays(16, 110, 190) },
  { slug: 'dots-fading', name: 'Fading dots', group: 'Dots', w: 400, h: 400, d: dots(8, 8, 50, (c, r) => 17 - (c + r) * 1.1) },
  { slug: 'dots-triangle', name: 'Dot triangle', group: 'Dots', w: 350, h: 350, d: dots(7, 7, 50, (c, r) => (c + r < 7 ? 9 : 0)) },
  { slug: 'dots-row', name: 'Row of dots', group: 'Dots', w: 480, h: 60, d: dots(8, 1, 60, () => 12) },
  { slug: 'plus-grid', name: 'Plus grid', group: 'Dots', w: 320, h: 320, line: 6, d: Array.from({ length: 16 }, (_, i) => { const [x, y] = [40 + (i % 4) * 80, 40 + Math.floor(i / 4) * 80]; return `M${x - 12} ${y}H${x + 12}M${x} ${y - 12}V${y + 12}`; }).join('') },
  { slug: 'star', name: 'Star', group: 'Marks', w: 400, h: 400, d: star(5, 200, 88) },
  { slug: 'seal', name: 'Seal', group: 'Marks', w: 400, h: 400, d: star(28, 200, 178) },
  { slug: 'cross', name: 'Plus', group: 'Marks', w: 300, h: 300, d: 'M110 0H190V110H300V190H190V300H110V190H0V110H110Z' },
  { slug: 'quote', name: 'Quote marks', group: 'Marks', w: 400, h: 300, d: 'M170 0C70 30 0 110 0 210A84 84 0 1 0 84 126C94 84 130 52 184 34ZM386 0C286 30 216 110 216 210A84 84 0 1 0 300 126C310 84 346 52 400 34Z' },
  { slug: 'heart', name: 'Heart', group: 'Marks', w: 400, h: 360, d: 'M200 360C60 250 0 180 0 105A102 102 0 0 1 200 66A102 102 0 0 1 400 105C400 180 340 250 200 360Z' },
  { slug: 'bolt', name: 'Lightning', group: 'Marks', w: 280, h: 400, d: 'M170 0L0 230H120L90 400L280 150H150Z' },
];
