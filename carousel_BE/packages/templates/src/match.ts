import type { SlidePlace, TemplateSlide } from '@vb/schema';

/**
 * Somebody's words into the places of a template's slide, without a model: which place each text goes to, and what has none.
 * Nothing is cut and nothing is dropped without being named (docs/carousel-design-tools-plan.md 3.5).
 */

/** A text of the user, or several that belong together. `ids`: the parts it comes from. */
export type Piece = { ids: string[]; text: string };
/** One point of a slide: its words, with a small title when it has one. */
export type Unit = { title?: Piece; text: Piece };
export type SlideWords = {
  head?: Piece; labels: Piece[]; units: Unit[]; action?: Piece; source?: Piece;
  /** The number of a step; `said`: the text that shows it now, "Step 2 of 5". */
  step?: { n: number; of: number; said: Piece[] };
};
/** `max`: the words are longer than their place, which holds this many characters. */
export type Placed = { slot: string; text: string; pieces: Piece[]; max?: number };
export type Match = { slideId: string; placed: Placed[]; left: Piece[]; cost: number };

// ── What a place is for ──────────────────────────────────────────────────────────────────────────────────────────

type Cell = { set: string; at: number; part: 'title' | 'text' };
/** `sign`: guides through the carousel ("Swipe"). `drawn`: belongs to the drawing of the layout. `never`: only its own words make sense there. */
export type SlotKind = { kind: 'head' | 'label' | 'body' | 'action' | 'number' | 'source' | 'sign' | 'drawn' | 'never' } | ({ kind: 'cell' } & Cell);

const NAMED: Record<string, Exclude<SlotKind['kind'], 'cell'>> = {
  Title: 'head', Headline: 'head', 'Boxed word': 'head', 'Headline end': 'head', Quote: 'head', Thought: 'head',
  Kicker: 'label', Topic: 'label', Chapter: 'label', Label: 'label', Stage: 'label', 'Tape text': 'label', 'Report name': 'label', Path: 'label', Command: 'label', 'Window title': 'label', Period: 'label',
  Body: 'body', 'Body 2': 'body', 'Key fact': 'body', Takeaway: 'body', Tip: 'body', Note: 'body',
  'Action text': 'action', Number: 'number', 'Big number': 'number', Source: 'source', 'Swipe text': 'sign', Versus: 'never',
  'Of total': 'never', 'Of text': 'never', 'Second action': 'never',
};
/** One of several alike: "Item 2 text", "Tag 3". */
const ROW = /^(Item|Card|Pop-up|Stop|Tag|Line|Question|Row|Result|Point|Share|Meaning|Mark) (\d)(?: (text|title|label|time|value|number))?$/;
/** One of two sides. */
const SIDE = /^(?:(?:Option|Side) )?(A|B|Weak|Strong|Myth|Fact|Small|Large)(?: (text|title|label|amount|point (\d)))?$/;
/** A box with a label of its own. */
const BOX = /^(Card|Practice|Goal)(?: (text|label))?$/;
const SECOND = new Set(['B', 'Strong', 'Fact', 'Large']);

export function slotKind(name: string): SlotKind {
  const known = NAMED[name];
  if (known) return { kind: known };
  const row = ROW.exec(name);
  if (row) {
    const [, set, n, part] = row;
    if (part === 'number' || set === 'Mark') return { kind: 'drawn' };
    const title = set === 'Share' || (part !== undefined && part !== 'text');
    return { kind: 'cell', set: set === 'Meaning' ? 'Share' : set!, at: Number(n), part: title ? 'title' : 'text' };
  }
  const side = SIDE.exec(name);
  if (side) {
    const [, which, part, point] = side;
    if (point && point !== '1') return { kind: 'never' };
    return { kind: 'cell', set: 'Side', at: SECOND.has(which!) ? 2 : 1, part: part && part !== 'text' && !point ? 'title' : 'text' };
  }
  const box = BOX.exec(name);
  if (box) return { kind: 'cell', set: box[1]!, at: 1, part: box[2] === 'label' ? 'title' : 'text' };
  throw new Error(`no rule for the place "${name}": add it to match.ts`);
}

type Places = { heads: string[]; labels: string[]; bodies: string[]; cells: { title?: string; text: string }[]; action?: string; number?: string; source?: string };
/** Labels that say something about the slide come before those that belong to the scenery (a path, a window). */
const LABEL_ORDER = Object.keys(NAMED).filter((n) => NAMED[n] === 'label');
function placesOf(slide: TemplateSlide): Places {
  const out: Places = { heads: [], labels: [], bodies: [], cells: [] };
  const cells = new Map<string, { title?: string; text?: string }>();
  for (const [name, { author }] of Object.entries(slide.slots)) {
    if (author) continue;
    const k = slotKind(name);
    if (k.kind === 'cell') { const key = `${k.set} ${k.at}`; cells.set(key, { ...cells.get(key), [k.part]: name }); continue; }
    if (k.kind === 'head') out.heads.push(name);
    else if (k.kind === 'label') out.labels.push(name);
    else if (k.kind === 'body') out.bodies.push(name);
    else if (k.kind === 'action' || k.kind === 'number' || k.kind === 'source') out[k.kind] = name;
  }
  out.labels.sort((a, b) => LABEL_ORDER.indexOf(a) - LABEL_ORDER.indexOf(b));
  out.cells = [...cells.values()].flatMap(({ title, text }) => (text ? [{ text, ...(title ? { title } : {}) }] : []));
  return out;
}

// ── Words into places ────────────────────────────────────────────────────────────────────────────────────────────

/** Longer than its place by up to this much, a text still goes there, in smaller letters; beyond it the letters would be too small. */
const STRETCH = 1.7;
const COST = { left: 60, leftChar: 0.5, over: 25, overChar: 0.8, noHead: 400, body: 6, cell: 4, cells: 12, label: 2, number: 5, noNumber: 14, alone: 34, action: 4 } as const;

/** A number by itself: "2", "02." */
const BARE = /^\W*\d+\W*$/;

const joined = (...pieces: Piece[]): Piece => ({ ids: pieces.flatMap((p) => p.ids), text: pieces.map((p) => p.text).join('\n') });
const whole = (u: Unit): Piece => (u.title ? joined(u.title, u.text) : u.text);

/** A title in three parts, one word of it in a box: the longest word that lets the rest fit. */
function threeParts(text: string, max: [number, number, number]): [string, string, string] | null {
  const words = text.split(' ');
  const fits = words.flatMap((word, i) => {
    const [a, b] = [words.slice(0, i).join(' '), words.slice(i + 1).join(' ')];
    return i > 0 && b && a.length <= max[0] && word.length <= max[1] && b.length <= max[2] ? [[a, word, b] as [string, string, string]] : [];
  });
  return fits.sort((a, b) => b[1].length - a[1].length)[0] ?? null;
}

const DIGITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** The number a cover begins with. A digit moves into the place for the number; a written one stays in the title too. */
function countOf(title: string): { n: string; rest: string } | null {
  const digit = /^(\d)\s+(\S.*)$/s.exec(title);
  if (digit) return { n: digit[1]!, rest: digit[2]! };
  const word = DIGITS.indexOf(/^\w+/.exec(title)?.[0].toLowerCase() ?? '') + 1;
  return word ? { n: String(word), rest: title } : null;
}

/** The words of one slide in one layout. `samples`: the template's own words, for the signs that stay. */
export function matchSlide(slide: TemplateSlide, place: SlidePlace, words: SlideWords, samples: Record<string, string> = {}): Match {
  const p = placesOf(slide);
  const max = (slot: string) => slide.slots[slot]!.max;
  const placed: Placed[] = [];
  const left: Piece[] = [];
  let cost = 0;
  const put = (slot: string, piece: Piece, text = piece.text): boolean => {
    if (text.length > max(slot) * STRETCH) return false;
    placed.push({ slot, text, pieces: [piece], ...(text.length > max(slot) ? { max: max(slot) } : {}) });
    return true;
  };
  const leave = (piece: Piece) => { left.push(piece); };
  /** What a set of placements costs, to compare two ways of dividing the points. */
  const priceOf = (some: Placed[], rest: Piece[]) => some.reduce((n, x) => n + (x.max ? COST.over + (x.text.length - x.max) * COST.overChar : 0), 0) + rest.reduce((n, x) => n + COST.left + x.text.length * COST.leftChar, 0);

  let { head } = words;
  let units = words.units;
  // Without a title the first point that is short enough takes its place: a slide needs something to read first.
  if (!head && p.heads.length && units[0] && !units[0].title && units[0].text.text.length <= max(p.heads[0]!)) { head = units[0].text; units = units.slice(1); }

  if (p.number && place === 'start' && head) {
    const count = countOf(head.text);
    if (count && count.n.length <= max(p.number)) {
      placed.push({ slot: p.number, text: count.n, pieces: count.rest === head.text ? [] : [head] });
      head = { ...head, text: count.rest };
    } else cost += COST.number;
  }
  if (head) {
    const parts = p.heads.length === 3 ? threeParts(head.text, p.heads.map(max) as [number, number, number]) : null;
    if (parts) p.heads.forEach((slot, i) => placed.push({ slot, text: parts[i]!, pieces: [head!] }));
    else if (p.heads.length !== 1 || !put(p.heads[0]!, head)) { leave(head); cost += COST.noHead; }
  } else if (p.heads.length) cost += COST.body;

  // The number of a step, and the text that said it.
  const labels = [...words.labels];
  if (words.step) {
    const { n, of, said } = words.step;
    if (!p.number) cost += COST.noNumber;
    if (p.number && place !== 'start') {
      const pad = (samples[p.number] ?? '').startsWith('0');
      placed.push({ slot: p.number, text: pad ? String(n).padStart(2, '0') : String(n), pieces: said.filter((x) => BARE.test(x.text)) });
      if ('Of total' in slide.slots) placed.push({ slot: 'Of total', text: `/ ${pad ? String(of).padStart(2, '0') : of}`, pieces: [] });
    }
    // "Step 2" beside a "2" says it twice: the one with more words stays, and without a place for it the number says it.
    const more = said.filter((x) => !BARE.test(x.text) || !p.number).sort((a, b) => b.text.length - a.text.length)[0];
    if (more && (!p.number || p.labels.some((slot) => more.text.length <= max(slot)))) labels.unshift(more);
  } else if (p.number && place !== 'start') cost += COST.number;

  const freeLabels = [...p.labels];
  for (const piece of labels) {
    const at = freeLabels.findIndex((slot) => piece.text.length <= max(slot));
    if (at >= 0) put(freeLabels.splice(at, 1)[0]!, piece);
    else units = [...units, { text: piece }];
  }
  cost += Math.min(freeLabels.length, 1) * COST.label;

  if (words.action) {
    if (p.action && put(p.action, words.action)) { /* it has its place */ } else units = [...units, { text: words.action }];
  } else if (p.action) cost += COST.action;
  if (words.source) { if (!p.source || !put(p.source, words.source)) leave(words.source); }

  // The points: the first ones as running text, the others in the boxes or lines of the layout. Every division is tried.
  type Way = { placed: Placed[]; left: Piece[]; cost: number };
  const ways: Way[] = Array.from({ length: units.length + 1 }, (_, running): Way => {
    const way: Way = { placed: [], left: [], cost: 0 };
    const into = (slot: string, piece: Piece): boolean => { const n = placed.length; const ok = put(slot, piece); if (ok) way.placed.push(...placed.splice(n)); return ok; };
    units.slice(0, running).forEach((unit, i) => {
      const slot = p.bodies[i];
      const last = way.placed.at(-1);
      const piece = whole(unit);
      if (slot ? into(slot, piece) : false) return;
      // Two short points share the last place when it holds both.
      if (last && last.text.length + piece.text.length + 1 <= max(last.slot)) { last.text = `${last.text}\n${piece.text}`; last.pieces = [...last.pieces, piece]; return; }
      way.left.push(piece);
    });
    const rest = units.slice(running);
    rest.forEach((unit, i) => {
      const cell = p.cells[i];
      if (!cell) { way.left.push(whole(unit)); return; }
      if (unit.title && cell.title && unit.title.text.length <= max(cell.title) && into(cell.text, unit.text)) { into(cell.title, unit.title); return; }
      if (!into(cell.text, whole(unit))) way.left.push(whole(unit));
    });
    const filled = Math.min(rest.length, p.cells.length);
    way.cost = priceOf(way.placed, way.left)
      + Math.max(0, p.bodies.length - running) * COST.body
      + (p.cells.length ? (filled ? (p.cells.length - filled) * COST.cell + (filled === 1 && p.cells.length > 1 ? COST.alone : 0) : COST.cells) : 0);
    return way;
  });
  const best = ways.reduce((a, b) => (b.cost < a.cost ? b : a));
  cost += priceOf(placed, left) + best.cost;
  return { slideId: slide.id, placed: [...placed, ...best.placed], left: [...left, ...best.left], cost };
}

/** The places that keep the template's own words: the sign to swipe on, and the numbers and marks beside filled lines. */
export function keptSamples(slide: TemplateSlide, place: SlidePlace, match: Match, samples: Record<string, string>): Placed[] {
  const has = new Set(match.placed.map((x) => x.slot));
  return Object.keys(slide.slots).flatMap((name): Placed[] => {
    if (slide.slots[name]!.author || has.has(name) || !samples[name]) return [];
    const { kind } = slotKind(name);
    const row = /^(Item|Mark) (\d)/.exec(name);
    const keep = kind === 'sign' ? place !== 'end' : kind === 'drawn' && !!row && (has.has(`Item ${row[2]} text`) || has.has(`Line ${row[2]}`));
    return keep ? [{ slot: name, text: samples[name]!, pieces: [] }] : [];
  });
}
