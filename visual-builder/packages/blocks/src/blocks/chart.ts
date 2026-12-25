import type { Hex } from '@vb/schema';
import { esc, fieldAttr, itemAttr, style } from '../common.ts';
import { paintOf, partPaints, wordsOn, type Paint } from '../charts/colors.ts';
import { ChartDataSchema, ChartItemSchema, CHART_ROWS_MAX, type ChartData } from '../charts/data.ts';
import { barCount, CHART_KINDS, chartKind, chartProblem, drawnRows, NUMBERED_BARS, type ChartKind, type ChartKindInfo } from '../charts/kinds.ts';
import { niceScale, plainNumber, shortNumber, type Scale } from '../charts/numbers.ts';
import { chartSample } from '../charts/samples.ts';
import type { BlockDef, BlockEnv } from '../types.ts';

/**
 * One chart, drawn from its numbers. Widths are shares of the room it has and heights are px, so it fits any width, and its
 * words are ordinary HTML that wraps. Nothing here measures: the canvas and the export draw the same.
 */

type Row = ChartData['items'][number];
type Draw = { data: ChartData; kind: ChartKindInfo; rows: Row[]; env: BlockEnv; paints: Paint[]; size: number; height: number; width: number };

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100 + 0;
const share = (n: number) => `${r2(n * 100)}%`;
const faint = (by: number) => `color-mix(in srgb, currentColor ${by}%, transparent)`;
/** About how wide words are, in px. Only used to keep room free; a little too much does no harm. */
const wide = (text: string, size: number) => Math.ceil([...text].length * size * 0.62);
const NUMBER = 'font-family:var(--font-accent);font-weight:var(--weight-accent);line-height:1.1';

const withUnit = (d: ChartData, n: string) => (d.before ? (n.startsWith('−') ? `−${d.unit}${n.slice(1)}` : `${d.unit}${n}`) : `${n}${d.unit}`);
const full = (d: ChartData, v: number) => withUnit(d, plainNumber(v));
/** The whole number when it has room for `chars` letters, else the short one. */
const fitting = (d: ChartData, v: number, chars: number) => { const s = full(d, v); return s.length <= chars ? s : withUnit(d, shortNumber(v)); };
/** The width of a chart that was not placed by hand, and so is not known here. */
const USUAL = 860;
const CLAMP = 'display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;overflow-wrap:anywhere';

/** Every row in the colour of the series, unless it has one of its own. */
const oneColor = ({ data, env, paints }: Draw) => (row: Row): Paint => (row.color ?? data.series[0]!.color ? paintOf((row.color ?? data.series[0]!.color)!, env) : paints[0]!);
const seriesPaint = ({ data, env, paints }: Draw) => (i: number): Paint => (data.series[i]?.color ? paintOf(data.series[i]!.color!, env) : paints[i]!);
const trackColor = ({ data, env }: Draw) => (data.track ? paintOf(data.track, env).css : faint(14));

/** Marks on the colour, so that columns beside each other are told apart without it too. */
function marks(i: number, p: Paint): string {
  const c = `color-mix(in srgb, ${wordsOn(p)} 34%, transparent)`;
  if (i === 1) return `background-image:repeating-linear-gradient(45deg, ${c} 0 4px, transparent 4px 14px)`;
  if (i === 2) return `background-image:radial-gradient(${c} 3px, transparent 3.5px);background-size:14px 14px`;
  return '';
}

function legend(d: Draw): string {
  if (d.kind.id !== 'grouped' || d.data.series.length < 2) return '';
  const paint = seriesPaint(d);
  return `<div${style('display:flex;flex-wrap:wrap;gap:10px 32px')}>${d.data.series.map((s, i) => `<div${style('display:flex;align-items:center;gap:12px;min-width:0')}>`
    + `<div${style(`width:${r1(d.size * 0.9)}px;height:${r1(d.size * 0.9)}px;border-radius:6px;flex:none`, `background-color:${paint(i).css}`, marks(i, paint(i)))}></div>`
    + `<span${fieldAttr(`series.${i}.name`)}${style('min-width:0;overflow-wrap:anywhere')}>${esc(s.name)}</span></div>`).join('')}</div>`;
}

const tickWidth = (d: ChartData, s: Scale, size: number) => Math.max(...s.ticks.map((t) => wide(withUnit(d, shortNumber(t)), size))) + 14;

/** Numbers of the rows as places between the lowest and the highest. Zero is always on it, unless a line is told otherwise. */
function scaleOf(d: Draw, numbered: boolean): Scale {
  const all = d.rows.flatMap((it) => it.values).filter((v): v is number => v !== null);
  let [low, high] = all.length ? [Math.min(...all), Math.max(...all)] : [0, 0];
  const line = ['line', 'lines'].includes(d.kind.id);
  if (!(line && d.data.zero === false)) { low = Math.min(0, low); high = Math.max(0, high); }
  if (!numbered) {
    if (line && d.data.zero === false && low === high) { low -= 1; high += 1; }
    return niceScale(low, high);
  }
  if (low === high) return { min: low - (line && low !== 0 ? 1 : 0), max: high + 1, ticks: [] };
  return { min: low, max: high, ticks: [] };
}

// ── Columns ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function columns(d: Draw): string {
  const { data, rows, size, height, width } = d;
  const n = barCount(data, d.kind);
  const grouped = d.kind.id === 'grouped';
  const show = grouped && data.show === 'values' && n > NUMBERED_BARS ? 'scale' : data.show;
  const scale = scaleOf(d, show !== 'scale');
  const label = show === 'values' ? r1(size * 1.1 + 8) : 0;
  const top = show === 'scale' ? size * 0.6 : label;
  const low = scale.min < 0 ? label : show === 'scale' ? size * 0.6 : 0;
  const y = (v: number) => r1(top + ((scale.max - v) / (scale.max - scale.min)) * (height - top - low));
  const gap = grouped ? 28 : Math.max(8, Math.round(56 / rows.length));
  const left = show === 'scale' ? tickWidth(data, scale, size) : 0;
  const chars = Math.max(4, Math.floor((width / n) * 0.95 / (size * 0.6)));
  const [own, ofSeries] = [oneColor(d), seriesPaint(d)];

  const bar = (v: number | null, p: Paint, i: number): string => {
    if (v === null) return `<div${style('flex:1;min-width:0')}></div>`;
    const [from, to] = [Math.min(y(v), y(0)), Math.max(y(v), y(0))];
    const h = v === 0 ? 0 : Math.max(2, r1(to - from));
    const c = Math.min(data.corners, h);
    const text = show === 'values' ? `<div${style('position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap', NUMBER, v < 0 ? `top:${r1(to + 8)}px` : `bottom:${r1(height - from + 6)}px`)}>${esc(fitting(data, v, chars))}</div>` : '';
    return `<div${style('position:relative;flex:1;min-width:0;max-width:180px')}>`
      + `<div data-bar${style(`position:absolute;left:0;right:0;top:${r1(from)}px;height:${h}px`, `border-radius:${v < 0 ? `0 0 ${c}px ${c}px` : `${c}px ${c}px 0 0`}`, `background-color:${p.css}`, grouped ? marks(i, p) : '')}></div>${text}</div>`;
  };
  const cells = rows.map((it, i) => `<div${itemAttr(it.id)}${style('flex:1;min-width:0;display:flex;flex-direction:column;gap:12px')}>`
    + `<div${style(`position:relative;height:${height}px;display:flex;justify-content:center;gap:${grouped ? 4 : 0}px`)}>${it.values.map((v, k) => bar(v, grouped ? ofSeries(k) : own(it), k)).join('')}</div>`
    + `<div${fieldAttr(`items.${i}.label`)}${style('text-align:center', CLAMP)}>${esc(it.label)}</div></div>`).join('');
  const base = `<div${style(`position:absolute;left:${left}px;right:0;top:${r1(y(0) - 1)}px;height:2px`, `background:${faint(45)}`)}></div>`;
  return `<div${style('position:relative;width:100%', left ? `padding-left:${left}px` : '')}>${show === 'scale' ? gridLines(d, scale, y, left) : ''}`
    + `<div${style(`position:relative;display:flex;align-items:flex-start;gap:${gap}px`)}>${cells}</div>${base}</div>`;
}

function gridLines({ data, size }: Draw, scale: Scale, y: (v: number) => number, left: number): string {
  return scale.ticks.map((t) => `<div${style(`position:absolute;left:${left}px;right:0;top:${r1(y(t) - 1)}px;height:2px`, `background:${faint(14)}`)}></div>`
    + `<div${style(`position:absolute;left:0;width:${left - 14}px;text-align:right;top:${r1(y(t) - size * 0.6)}px;line-height:1.2;white-space:nowrap`, 'opacity:0.8')}>${esc(withUnit(data, shortNumber(t)))}</div>`).join('');
}

// ── Rows ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const NAMES = '32%';
function bars(d: Draw): string {
  const { data, rows, size, height, width } = d;
  const show = data.show;
  const scale = scaleOf(d, show !== 'scale');
  const text = (v: number) => fitting(data, v, 10);
  const roomFor = (test: (v: number) => boolean) => Math.max(0, ...rows.flatMap((it) => it.values).filter((v): v is number => v !== null && test(v)).map((v) => wide(text(v), size) + 14));
  const [left, right] = show === 'values' ? [scale.min < 0 ? roomFor((v) => v < 0) : 0, roomFor((v) => v >= 0)] : [0, show === 'scale' ? size : 0];
  const at = (v: number) => (v - scale.min) / (scale.max - scale.min);
  const x = (v: number) => `calc(${left}px + (100% - ${left + right}px) * ${r2(at(v) * 100) / 100})`;
  const own = oneColor(d);
  const each = r1(height / rows.length);
  const thick = Math.round(Math.max(12, Math.min(96, each * 0.64)));
  const list = rows.map((it, i) => {
    const v = it.values[0]!;
    const p = own(it);
    const c = Math.min(data.corners, thick / 2);
    const drawn = v === null ? '' : `<div data-bar${style(`position:absolute;top:0;bottom:0;left:${x(Math.min(v, 0))}`, `width:calc((100% - ${left + right}px) * ${r2(Math.abs(at(v) - at(0)) * 100) / 100})`, v === 0 ? '' : 'min-width:2px', `border-radius:${v < 0 ? `${c}px 0 0 ${c}px` : `0 ${c}px ${c}px 0`}`, `background:${p.css}`)}></div>`
      + (show === 'values' ? `<div${style('position:absolute;top:50%;transform:translateY(-50%);white-space:nowrap', NUMBER, v < 0 ? `right:calc(100% - ${x(v)} + 12px)` : `left:calc(${x(v)} + 12px)`)}>${esc(text(v))}</div>` : '');
    return `<div${itemAttr(it.id)}${style(`position:relative;display:flex;align-items:center;gap:16px;min-height:${each}px`)}>`
      + `<div${fieldAttr(`items.${i}.label`)}${style(`width:${NAMES};flex:none;text-align:right`, CLAMP)}>${esc(it.label)}</div>`
      + `<div${style(`position:relative;flex:1;min-width:0;height:${thick}px`)}>${drawn}</div></div>`;
  }).join('');
  const over = (inner: string, more = '') => `<div${style(`position:absolute;left:calc(${NAMES} + 16px);right:0;top:0;bottom:0`, more)}>${inner}</div>`;
  const base = over(`<div${style(`position:absolute;top:0;bottom:0;width:2px;left:calc(${x(0)} - 1px)`, `background:${faint(45)}`)}></div>`);
  if (show !== 'scale') return `<div${style('position:relative;width:100%')}>${list}${base}</div>`;
  const lines = over(scale.ticks.map((t) => `<div${style(`position:absolute;top:0;bottom:0;width:2px;left:calc(${x(t)} - 1px)`, `background:${faint(14)}`)}></div>`).join(''));
  // Every second name of the scale when they are long.
  const every = scale.ticks.length * Math.max(...scale.ticks.map((t) => wide(withUnit(data, shortNumber(t)), size) + 16)) > width * 0.62 ? 2 : 1;
  const names = `<div${style(`position:relative;margin-left:calc(${NAMES} + 16px);height:${r1(size * 1.2)}px;margin-top:10px`)}>${scale.ticks.map((t, i) => (i % every ? '' : `<div${style(`position:absolute;left:${x(t)};transform:translateX(-50%);white-space:nowrap`, 'opacity:0.8')}>${esc(withUnit(data, shortNumber(t)))}</div>`)).join('')}</div>`;
  return `<div${style('width:100%')}><div${style('position:relative')}>${lines}${list}${base}</div>${names}</div>`;
}

// ── Lines ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The second to fourth line are broken in their own way, so that they are told apart without their colour. */
const DASHES = ['', '18 12', '3 12', '26 10 3 10'];

function lines(d: Draw): string {
  const { data, rows, size, height, width } = d;
  const several = d.kind.id === 'lines' && data.series.length > 1;
  const numbered = data.show === 'values' && !several;
  const scale = scaleOf(d, data.show !== 'scale');
  const room = numbered ? size * 1.1 + 22 : data.show === 'scale' ? size * 0.6 : 10;
  const low = numbered ? size * 1.1 + 20 : (several && data.show !== 'scale') ? size * 0.7 + 10 : data.show === 'scale' ? size * 0.6 : 10;
  const y = (v: number) => r1(room + ((scale.max - v) / (scale.max - scale.min)) * (height - room - low));
  const n = rows.length;
  const x = (i: number) => (i + 0.5) / n;
  const left = data.show === 'scale' ? tickWidth(data, scale, size) : 0;
  const paint = seriesPaint(d);
  const count = d.kind.series === 1 ? 1 : data.series.length;
  const W = 1000;

  let shapes = '';
  let dots = '';
  for (let s = 0; s < count; s++) {
    const p = paint(s);
    // A row without a number leaves a gap; it is not drawn as zero.
    const parts: [number, number][][] = [[]];
    rows.forEach((it, i) => { const v = it.values[s] ?? null; if (v === null) { if (parts.at(-1)!.length) parts.push([]); } else parts.at(-1)!.push([x(i), y(v)]); });
    for (const part of parts.filter((q) => q.length)) {
      const path = part.map(([a, b], i) => `${i ? 'L' : 'M'}${r1(a * W)} ${b}`).join(' ');
      if (d.kind.id === 'area' && part.length > 1) shapes += `<path d="${path} L${r1(part.at(-1)![0] * W)} ${y(0)} L${r1(part[0]![0] * W)} ${y(0)} Z"${style(`fill:${p.css};fill-opacity:0.24;stroke:none`)}></path>`;
      if (part.length > 1) shapes += `<path d="${path}" fill="none" vector-effect="non-scaling-stroke" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"${DASHES[s] ? ` stroke-dasharray="${DASHES[s]}"` : ''}${style(`stroke:${p.css}`)}></path>`;
      for (const [a, b] of part) dots += `<div data-dot${style(`position:absolute;left:${share(a)};top:${b}px;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%`, `background:${p.css}`)}></div>`;
    }
  }

  let numbers = '';
  if (numbered) {
    const values = rows.map((it) => it.values[0] ?? null);
    const widest = Math.max(...values.map((v) => (v === null ? 0 : wide(fitting(data, v, 7), size))));
    // With little room only the ends, the highest and the lowest have their number.
    const known = values.flatMap((v, i) => (v === null ? [] : [i]));
    const most = known.reduce((a, i) => (values[i]! > values[a]! ? i : a), known[0] ?? 0);
    const least = known.reduce((a, i) => (values[i]! < values[a]! ? i : a), known[0] ?? 0);
    const each = (width - left) / n;
    const crowded = widest + 8 > each;
    const kept: number[] = [];
    if (crowded) for (const i of [known.at(-1), known[0], most, least]) if (i !== undefined && !kept.some((k) => Math.abs(k - i) * each < widest + 8)) kept.push(i);
    values.forEach((v, i) => {
      if (v === null || (crowded && !kept.includes(i))) return;
      const [a, b] = [values[i - 1] ?? null, values[i + 1] ?? null];
      const valley = (a !== null && a > v) && (b === null || b > v) || (a === null && b !== null && b > v && i > 0);
      const under = valley && y(v) + size * 1.1 + 18 <= height;
      // At the two ends of a crowded chart the number is wider than its place.
      const shift = widest > each ? (i === 0 ? 'left:0' : i === n - 1 ? 'right:0' : '') : '';
      numbers += `<div${style('position:absolute;white-space:nowrap', NUMBER, shift || `left:${share(x(i))};transform:translateX(-50%)`, under ? `top:${r1(y(v) + 16)}px` : `top:${r1(y(v) - 16 - size * 1.1)}px`)}>${esc(fitting(data, v, 7))}</div>`;
    });
  }

  // The name of a line stands at its end. Names that would lie on each other move apart.
  let ends = '';
  let side = 0;
  if (several) {
    const names = data.series.map((s, i) => {
      const at = rows.reduce((last, it, k) => ((it.values[i] ?? null) === null ? last : k), -1);
      const v = at < 0 ? null : rows[at]!.values[i]!;
      return { i, text: s.name, v: v !== null && data.show === 'values' ? fitting(data, v, 7) : '', y: v === null ? null : y(v) };
    }).filter((e) => e.y !== null).sort((a, b) => a.y! - b.y!);
    side = Math.min(300, width * 0.4, Math.max(0, ...names.map((e) => wide(e.text, size) + (e.v ? wide(e.v, size) + 10 : 0))) + 8);
    const line = size * 1.25;
    const tops = names.map((e) => e.y! - line / 2);
    for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + line);
    const over = (tops.at(-1) ?? 0) + line - height;
    if (over > 0) { tops[tops.length - 1]! -= over; for (let i = tops.length - 2; i >= 0; i--) tops[i] = Math.min(tops[i]!, tops[i + 1]! - line); }
    ends = names.map((e, k) => `<div${style(`position:absolute;right:0;width:${side - 8}px;top:${r1(tops[k]!)}px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`)}>`
      + `${e.v ? `<span${style('font-family:var(--font-accent);font-weight:var(--weight-accent)')}>${esc(e.v)}</span> ` : ''}<span${fieldAttr(`series.${e.i}.name`)}>${esc(e.text)}</span></div>`).join('');
  }

  // Names under the points; every second or third when they have no room.
  const word = Math.max(0, ...rows.flatMap((it) => it.label.split(/\s+/)).map((w) => wide(w, size)));
  const every = Math.max(1, Math.min(n - 1, Math.ceil((word + 6) / ((width - left - side) / n))));
  const cells = rows.map((it, i) => {
    const named = i % every === 0;
    const room_ = Math.min(every, 2 * Math.min(i, n - 1 - i) + 1);
    return `<div${itemAttr(it.id)}${style('position:relative;flex:1;min-width:0', `padding-top:${height + 12}px`)}>${named ? `<div${fieldAttr(`items.${i}.label`)}${style('text-align:center', every > 1 ? `width:${every * 100}%;margin-left:${-(every - 1) * 50}%` : '', every > 1 && room_ < every && i === 0 ? 'margin-left:0;text-align:left' : '', CLAMP)}>${esc(it.label)}</div>` : ''}</div>`;
  }).join('');
  const base = scale.min <= 0 && scale.max >= 0 && data.zero !== false ? `<div${style(`position:absolute;left:0;right:0;top:${r1(y(0) - 1)}px;height:2px`, `background:${faint(45)}`)}></div>` : '';
  const plot = `<div${style('position:relative')}>${base}<svg viewBox="0 0 ${W} ${height}" preserveAspectRatio="none"${style(`position:absolute;left:0;top:0;width:100%;height:${height}px;overflow:visible`)}>${shapes}</svg>${dots}${numbers}`
    + `<div${style('position:relative;display:flex;align-items:flex-start')}>${cells}</div></div>`;
  return `<div${style('position:relative;width:100%', `padding:0 ${side}px 0 ${left}px`)}>${data.show === 'scale' ? `<div${style(`position:absolute;left:0;right:${side}px;top:0;height:${height}px`)}>${gridLines(d, scale, y, left)}</div>` : ''}${plot}${ends}</div>`;
}

// ── Parts of a whole ─────────────────────────────────────────────────────────────────────────────────────────────────

const point = (c: number, r: number, turn: number) => `${r2(c + r * Math.sin(turn * 2 * Math.PI))} ${r2(c - r * Math.cos(turn * 2 * Math.PI))}`;
/** A piece of a ring from one share of the turn to another, with a hole of radius `hole`. */
function piece(c: number, r: number, hole: number, from: number, to: number): string {
  if (to - from >= 0.99999) {
    const round = (q: number, way: 0 | 1) => `M${point(c, q, 0)} A${q} ${q} 0 0 ${way} ${point(c, q, 0.5)} A${q} ${q} 0 0 ${way} ${point(c, q, 0)} Z`;
    return hole ? `${round(r, 1)} ${round(hole, 0)}` : round(r, 1);
  }
  const big = to - from > 0.5 ? 1 : 0;
  return hole
    ? `M${point(c, r, from)} A${r} ${r} 0 ${big} 1 ${point(c, r, to)} L${point(c, hole, to)} A${hole} ${hole} 0 ${big} 0 ${point(c, hole, from)} Z`
    : `M${r2(c)} ${r2(c)} L${point(c, r, from)} A${r} ${r} 0 ${big} 1 ${point(c, r, to)} Z`;
}

function pie(d: Draw): string {
  const { data, rows, env, paints, size, height } = d;
  const [c, r] = [height / 2, height / 2 - 2];
  const hole = d.kind.id === 'donut' ? r2(r * 0.58) : 0;
  const values = rows.map((it) => Math.max(0, it.values[0] ?? 0));
  const sum = values.reduce((a, b) => a + b, 0);
  const percent = data.unit.trim() === '%';
  let from = 0;
  const slices = sum === 0 ? `<path d="${piece(c, r, hole, 0, 1)}"${style(`fill:${trackColor(d)}`)}></path>` : rows.map((it, i) => {
    const part = values[i]! / sum;
    if (part === 0) return '';
    const [a, b] = [from, from + part];
    from = b;
    const p = it.color ? paintOf(it.color, env) : paints[i]!;
    const text = percent ? full(data, values[i]!) : `${Math.round(part * 100)}%`;
    const at = hole ? (r + hole) / 2 : r * (part > 0.99 ? 0 : 0.66);
    // Words only where the piece is wide enough for them.
    const fits = part > 0.99 || 2 * Math.PI * at * part > wide(text, size) + 12;
    const [tx, ty] = point(c, at, part > 0.99 && hole ? 0 : (a + b) / 2).split(' ');
    return `<g${itemAttr(it.id)}><path d="${piece(c, r, hole, a, b)}" stroke-width="${part > 0.99999 ? 0 : 4}" stroke-linejoin="round"${style(`fill:${p.css};stroke:var(--bg)`)}></path>`
      + (data.show !== 'none' && fits ? `<text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" font-size="${size}"${style(`fill:${wordsOn(p)};font-family:var(--font-accent);font-weight:var(--weight-accent)`)}>${esc(text)}</text>` : '') + '</g>';
  }).join('');
  const middle = hole && data.middle ? `<div${style('position:absolute;inset:0;display:flex;align-items:center;justify-content:center')}><div${fieldAttr('middle')}${style(`width:${share((hole * 1.6) / height)};text-align:center;font-family:var(--font-secondary);font-weight:var(--weight-secondary);font-size:${r1(size * 1.25)}px;line-height:1.15`, CLAMP)}>${esc(data.middle)}</div></div>` : '';
  const drawing = `<div${style(`position:relative;flex:0 1 ${height}px;min-width:0;max-width:100%;aspect-ratio:1`)}><svg viewBox="0 0 ${height} ${height}" width="100%" height="100%"${style('display:block')}>${slices}</svg>${middle}</div>`;
  if (data.names === false) return `<div${style('display:flex;justify-content:center;width:100%')}>${drawing}</div>`;
  const names = rows.map((it, i) => {
    const p = it.color ? paintOf(it.color, env) : paints[i]!;
    const v = it.values[0] ?? null;
    return `<div${style('display:flex;align-items:baseline;gap:14px;min-width:0')}><div${style(`width:${r1(size * 0.8)}px;height:${r1(size * 0.8)}px;border-radius:6px;flex:none;align-self:center;background:${p.css}`)}></div>`
      + `<div${fieldAttr(`items.${i}.label`)}${style('flex:1;min-width:0;overflow-wrap:anywhere')}>${esc(it.label)}</div>`
      + `${v !== null && data.show !== 'none' ? `<div${style(NUMBER, 'white-space:nowrap')}>${esc(fitting(data, v, 9))}</div>` : ''}</div>`;
  }).join('');
  return `<div${style('display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:28px 48px;width:100%')}>${drawing}<div${style(`flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:${r1(size * 0.7)}px`)}>${names}</div></div>`;
}

// ── One share of a whole ─────────────────────────────────────────────────────────────────────────────────────────────

const wholeOf = ({ data, kind, rows }: Draw) => (kind.id === 'progress' && data.longest ? Math.max(...rows.map((it) => it.values[0] ?? 0)) || 1 : data.of);
const filledShare = (d: Draw, row: Row) => Math.min(1, Math.max(0, (row.values[0] ?? 0) / wholeOf(d)));
const under = (d: Draw, row: Row) => (row.label ? `<div${fieldAttr('items.0.label')}${style('text-align:center;max-width:100%;overflow-wrap:anywhere')}>${esc(row.label)}</div>` : '');
/** As large as fits into this width. */
const fitSize = (text: string, width: number, most: number) => Math.round(Math.min(most, width / Math.max(1, [...text].length * 0.6)));
/** Words that are part of the drawing, so that they shrink with it. */
const middleText = (x: number, y: number, base: 'central' | 'auto', size: number, text: string) => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="middle" dominant-baseline="${base}" font-size="${size}"${style('fill:currentColor;font-family:var(--font-accent);font-weight:var(--weight-accent)')}>${esc(text)}</text>`;
const stacked = (inner: string) => `<div${style('display:flex;flex-direction:column;align-items:center;gap:18px;width:100%')}>${inner}</div>`;

function ring(d: Draw): string {
  const row = d.rows[0]!;
  const { height: h, data } = d;
  const thick = r1(h * 0.14);
  const r = r1((h - thick) / 2);
  const around = 2 * Math.PI * r;
  const f = filledShare(d, row);
  const circle = (color: string, dash = '') => `<circle cx="${h / 2}" cy="${h / 2}" r="${r}" fill="none" stroke-width="${thick}"${dash}${style(`stroke:${color}`)}></circle>`;
  // Round ends would make a small share look larger, so they begin where they fit into the share itself.
  const cap = data.corners > 0 && f < 1 && f * around > thick ? thick : 0;
  const arc = f > 0 ? `<g transform="rotate(-90 ${h / 2} ${h / 2})">${circle(oneColor(d)(row).css, ` stroke-dasharray="${r2(f >= 1 ? around + 1 : f * around - cap)} ${r2(around + 1)}"${cap ? ` stroke-dashoffset="${r2(-cap / 2)}" stroke-linecap="round"` : ''}`)}</g>` : '';
  const text = row.values[0] === null || data.show === 'none' ? '' : fitting(data, row.values[0]!, 7);
  const number = text ? middleText(h / 2, h / 2, 'central', fitSize(text, h - thick * 2.6, h * 0.26), text) : '';
  return stacked(`<div${itemAttr(row.id)}${style(`width:${h}px;max-width:100%`)}><svg viewBox="0 0 ${h} ${h}" width="100%"${style('display:block')}>${circle(trackColor(d))}${arc}${number}</svg></div>${under(d, row)}`);
}

function gauge(d: Draw): string {
  const row = d.rows[0]!;
  const { height: h, data } = d;
  // Half a ring: as high as the drawing, twice as wide.
  const thick = r1(h * 0.21);
  const R = r1(h - 2);
  const c = R + 2;
  const f = filledShare(d, row);
  const half = (to: number) => {
    const at = (r: number, s: number) => `${r2(c - r * Math.cos(s * Math.PI))} ${r2(c - r * Math.sin(s * Math.PI))}`;
    const inner = r1(R - thick);
    return `M${at(R, 0)} A${R} ${R} 0 0 1 ${at(R, to)} L${at(inner, to)} A${inner} ${inner} 0 0 0 ${at(inner, 0)} Z`;
  };
  const text = row.values[0] === null || data.show === 'none' ? '' : fitting(data, row.values[0]!, 7);
  const size = fitSize(text || '0', (R - thick) * 1.5, h * 0.5);
  const number = text ? middleText(c, h - size * 0.06, 'auto', size, text) : '';
  return stacked(`<div${itemAttr(row.id)}${style(`width:${r1(c * 2)}px;max-width:100%`)}><svg viewBox="0 0 ${r1(c * 2)} ${h}" width="100%"${style('display:block')}><path d="${half(1)}"${style(`fill:${trackColor(d)}`)}></path>${f > 0 ? `<path d="${half(f)}"${style(`fill:${oneColor(d)(row).css}`)}></path>` : ''}${number}</svg></div>${under(d, row)}`);
}

function progress(d: Draw): string {
  const { data, rows, size, height, width } = d;
  const own = oneColor(d);
  const each = height / rows.length;
  const gap = Math.max(12, each * 0.2);
  const thick = Math.round(Math.max(10, Math.min(72, each - gap - size * 1.25 - 10)));
  const c = Math.min(data.corners, thick / 2);
  return `<div${style(`display:flex;flex-direction:column;justify-content:space-between;gap:${r1(gap)}px;width:100%`)}>${rows.map((it, i) => {
    const v = it.values[0]!;
    return `<div${itemAttr(it.id)}${style('display:flex;flex-direction:column;gap:10px')}><div${style('display:flex;justify-content:space-between;align-items:flex-end;gap:20px')}>`
      + `<div${fieldAttr(`items.${i}.label`)}${style('min-width:0;overflow-wrap:anywhere;line-height:1.25')}>${esc(it.label)}</div>${v === null || data.show === 'none' ? '' : `<div${style(NUMBER, 'white-space:nowrap')}>${esc(fitting(data, v, 12))}</div>`}</div>`
      + `<div${style(`height:${thick}px;border-radius:${c}px;overflow:hidden`, `background:${trackColor(d)}`)}><div data-bar${style(`height:100%;width:${share(filledShare(d, it))};border-radius:${c}px`, `background:${own(it).css}`)}></div></div></div>`;
  }).join('')}</div>`;
}

const PERSON = { w: 188, h: 290, d: 'M94 22 A56 56 0 1 1 94 134 A56 56 0 1 1 94 22 Z M16 290 V226 C16 172 50 150 94 150 C138 150 172 172 172 226 V290 Z' };
/** So many figures can still be counted; a larger whole is shown by ten. */
const PEOPLE_MAX = 20;
function people(d: Draw): string {
  const row = d.rows[0]!;
  const { data, height } = d;
  const n = Number.isInteger(data.of) && data.of <= PEOPLE_MAX ? data.of : 10;
  const perLine = n <= 6 ? n : n <= 12 ? Math.ceil(n / 2) : n <= 15 ? 5 : 10;
  const linesOf = Math.ceil(n / perLine);
  const gap = Math.round(Math.min(40, height * 0.06));
  const h = r1((height - gap * (linesOf - 1)) / linesOf);
  const on = filledShare(d, row) * n;
  const [fill, rest] = [oneColor(d)(row).css, trackColor(d)];
  const figure = (i: number) => {
    const f = r2(Math.min(1, Math.max(0, on - i)));
    const w = r2(PERSON.w * f);
    return `<svg viewBox="0 22 ${PERSON.w} ${PERSON.h - 22}"${style(`flex:0 1 ${r1((h * PERSON.w) / (PERSON.h - 22))}px;min-width:0;max-height:${h}px`)}>${f < 1 ? `<path d="${PERSON.d}"${style(`fill:${rest}`)}></path>` : ''}`
      // The filled share of one figure is a window onto the whole of it.
      + `${f === 1 ? `<path d="${PERSON.d}"${style(`fill:${fill}`)}></path>` : f > 0 ? `<svg x="0" y="22" width="${w}" height="${PERSON.h - 22}" viewBox="0 22 ${w} ${PERSON.h - 22}"><path d="${PERSON.d}"${style(`fill:${fill}`)}></path></svg>` : ''}</svg>`;
  };
  const list = Array.from({ length: linesOf }, (_, l) => `<div${style(`display:flex;justify-content:${linesOf > 1 && n % perLine ? 'flex-start' : 'space-between'};gap:12px`)}>${Array.from({ length: Math.min(perLine, n - l * perLine) }, (_x, i) => figure(l * perLine + i)).join('')}</div>`).join('');
  const v = row.values[0] ?? null;
  const number = v === null || data.show === 'none' ? '' : `<div${style(NUMBER, `white-space:nowrap;font-size:${r1(d.size * 1.8)}px`)}>${esc(data.unit ? full(data, v) : `${plainNumber(v)} of ${plainNumber(data.of)}`)}</div>`;
  const words = number || row.label ? `<div${style('display:flex;align-items:center;gap:20px;margin-top:24px')}>${number}${row.label ? `<div${fieldAttr('items.0.label')}${style('min-width:0;overflow-wrap:anywhere')}>${esc(row.label)}</div>` : ''}</div>` : '';
  return `<div${itemAttr(row.id)}${style('width:100%')}><div${style(`display:flex;flex-direction:column;gap:${gap}px;width:100%`)}>${list}</div>${words}</div>`;
}

const DRAW: Record<ChartKind, (d: Draw) => string> = { column: columns, grouped: columns, row: bars, line: lines, lines, area: lines, pie, donut: pie, ring, progress, gauge, people };

/** The words and numbers a reader sees, for the check of claims: what the kind does not draw is not said. */
function chartTexts(data: ChartData, design: string): string[] {
  const kind = chartKind(design);
  if (!kind) return [];
  const several = kind.series > 1 && data.series.length > 1;
  return [
    ...drawnRows(data, kind).flatMap((it) => {
      const named = it.values.flatMap((v, i) => (v === null ? [] : [`${several ? `${data.series[i]!.name} ` : ''}${full(data, v)}`]));
      return [`${it.label}${it.label && named.length ? ': ' : ''}${named.join(', ')}`].filter(Boolean);
    }),
    ...(design === 'donut' && data.middle ? [data.middle] : []),
    ...(data.note ? [data.note] : []),
  ];
}

const partsColored = (kind: ChartKindInfo) => kind.id === 'pie' || kind.id === 'donut';
const paintsFor = (data: ChartData, kind: ChartKindInfo, env: Pick<BlockEnv, 'tokens' | 'palette'>) => partPaints(partsColored(kind) ? data.items.length : kind.series > 1 ? data.series.length : 1, env);

export type ChartColor = { /** Where the colour is set, inside the data. */ path: string; name: string; hex: Hex; /** It was chosen, and does not come from the palette. */ own: boolean };
/** The colours the drawing has now, with the place where each can be changed. */
export function chartColors(data: ChartData, design: string, env: Pick<BlockEnv, 'tokens' | 'palette'>): ChartColor[] {
  const kind = chartKind(design);
  if (!kind) return [];
  const paints = paintsFor(data, kind, env);
  const of = (path: string, name: string, own: string | undefined, else_: Paint): ChartColor => ({ path, name, hex: (own ? paintOf(own, env) : else_).hex, own: !!own });
  if (partsColored(kind)) return data.items.map((it, i) => of(`items.${i}.color`, it.label || `Part ${i + 1}`, it.color, paints[i]!));
  if (kind.series > 1) return data.series.map((s, i) => of(`series.${i}.color`, s.name || `Numbers ${i + 1}`, s.color, paints[i]!));
  const first = data.series[0]!.color;
  const all = of('series.0.color', kind.one ? 'Filled part' : ['line', 'area'].includes(kind.id) ? 'Line' : 'All bars', first, paints[0]!);
  if (kind.one || ['line', 'area'].includes(kind.id)) return [all];
  return [all, ...data.items.map((it, i) => of(`items.${i}.color`, it.label || `Row ${i + 1}`, it.color, first ? paintOf(first, env) : paints[0]!))];
}

export const chart: BlockDef<ChartData> = {
  name: 'chart',
  designs: CHART_KINDS.map((k) => k.id) as unknown as readonly [ChartKind, ...ChartKind[]],
  description: 'A chart drawn from its numbers, of twelve kinds that share the same data.',
  schema: ChartDataSchema,
  lists: { items: { min: 1, max: CHART_ROWS_MAX, item: ChartItemSchema } },
  editor: [],
  sample: chartSample('column'),
  fits: chartProblem,
  texts: chartTexts,
  render(data, design, env) {
    const kind = chartKind(design)!;
    const d: Draw = { data, kind, rows: drawnRows(data, kind), env, paints: paintsFor(data, kind, env), size: data.size, height: Math.round(data.height), width: env.width ?? USUAL };
    const note = data.note ? `<div${fieldAttr('note')}${style('opacity:0.8')}>${esc(data.note)}</div>` : '';
    return `<div${style('display:flex;flex-direction:column;gap:22px;width:100%', `font-family:var(--font-body);font-weight:var(--weight-body);font-size:${data.size}px;line-height:1.2`, data.ink ? `color:${paintOf(data.ink, env).css}` : '')}>${legend(d)}${DRAW[kind.id](d)}${note}</div>`;
  },
};
