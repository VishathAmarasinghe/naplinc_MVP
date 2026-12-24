import { NO_WORDS, PAGE_FOOTER_NAME, type BrandPartKind, type BrandWords, type Design, type ElementNode, type Node, type Operation, type OwnBrand, type Run } from '@vb/schema';
import { isPageNumber } from './slides.ts';
import { isElement } from './tree.ts';

/**
 * Where a carousel shows whose it is, and the operations that change it. A part that was changed once is marked (`brand`) and
 * found by that. The first time it is found by its words, by its name, or by where it stands, whoever drew it: an agent, a
 * template or the user. A title or a sentence that only mentions the name is never touched.
 */

export type BrandPart = { pageId: string; id: string; kind: BrandPartKind; node: Node; /** By itself or with a box around it. */ hidden: boolean };
export type KnownWords = Record<keyof BrandWords, Set<string>> & { /** There is no person: who signed is the company. */ firm: boolean };

const FIELDS = ['name', 'handle', 'company', 'website'] as const;
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const key = (s: string) => flat(s).toLowerCase();
export const textOf = (n: Node): string => { const e = n as ElementNode; return e.runs ? e.runs.map((r) => r.text).join('') : isElement(n) ? (e.children ?? []).map(textOf).join(' ') : ''; };

/** Every name this user's carousels may carry. `made`: the one this carousel was made with. */
export function knownWords(own: Pick<OwnBrand, 'words' | 'former'>, made: { name: string; handle: string }[] = []): KnownWords {
  const all: Partial<BrandWords>[] = [own.words, ...own.former, ...made];
  const known = { ...Object.fromEntries(FIELDS.map((f) => [f, new Set(all.map((w) => key(w[f] ?? '')).filter(Boolean))])), firm: !own.words.name && !!own.words.company } as KnownWords;
  // Without a person the agents signed as the company.
  if (known.firm) for (const [mine, theirs] of [['company', 'name'], ['website', 'handle']] as const) for (const w of known[theirs]) known[mine].add(w);
  return known;
}

const AREA = new Set([PAGE_FOOTER_NAME, 'Footer', 'Signature']);
const NAMED: [RegExp, BrandPartKind][] = [
  [/^(?:footer |cover |closing )?(?:brand|name|author)(?: name)? (?:and|&|\+) handle$/i, 'person'],
  [/^(?:footer |cover |closing )?(?:author|brand|brand name|author name)$/i, 'name'],
  [/^(?:footer |cover |closing |author )?handle$/i, 'handle'],
];
const PICTURE: [RegExp, BrandPartKind][] = [[/^(?:brand )?logo$/i, 'logo'], [/^(?:author |profile )?(?:photo|picture)$|^avatar$/i, 'photo']];
const SWIPE_NAME = /^swipe(?: (?:cue|sign|hint|text|label|arrow))?$/i;
const SWIPE_WORDS = /^swipe\b[^.!?]{0,14}$/i;
const NO_LINE = new Set(['headline', 'title', 'subtitle', 'number']);

/** What a drawn text says about the brand, by its words alone. */
function byWords(text: string, known: KnownWords, area: boolean): BrandPartKind | null {
  const t = key(text);
  if (!t) return null;
  const both = (a: Set<string>, b: Set<string>) => [...a].some((x) => t.startsWith(x) && b.has(t.slice(x.length).replace(/^[\s·•|,/–—-]+/, '')) && t.length > x.length);
  for (const [one, two, kind] of [['name', 'handle', 'person'], ['company', 'website', 'firm']] as const) if (both(known[one], known[two])) return kind;
  // A name both of them have is the person's, unless there is none.
  const order = known.firm ? (['company', 'website', 'name', 'handle'] as const) : FIELDS;
  for (const f of order) if (known[f].has(t)) return f;
  return area && /^@[\w.-]{2,40}$/.test(t) ? 'handle' : null;
}

/** All parts of the brand on the slides, in the order they are drawn. */
export function brandParts(design: Design, known: KnownWords): BrandPart[] {
  const asFirm = (k: BrandPartKind): BrandPartKind => (known.firm ? ({ name: 'company', handle: 'website', person: 'firm' } as Partial<Record<BrandPartKind, BrandPartKind>>)[k] ?? k : k);
  return design.pages.flatMap((page, index) => {
    const out: BrandPart[] = [];
    const at = { index, total: design.pages.length };
    /** `beside`: the names of the parts next to it. */
    const visit = (n: Node, up: { area: boolean; hidden: boolean; beside: string[] }): void => {
      const hidden = up.hidden || !!n.hidden;
      const add = (kind: BrandPartKind) => { out.push({ pageId: page.id, id: n.id, kind, node: n, hidden }); };
      if (n.brand) { if (n.brand !== 'replaced') add(n.brand); return; }
      const name = n.name ?? '';
      const area = up.area || AREA.has(name);
      const signed = area || up.beside.filter((x) => NAMED.some(([re]) => re.test(x))).length > 1;
      if (n.type === 'image') { const kind = signed ? PICTURE.find(([re]) => re.test(name))?.[1] : undefined; if (kind) add(kind); return; }
      if (n.type === 'icon') { if (SWIPE_NAME.test(name)) add('swipe'); return; }
      if (!isElement(n)) return;
      if (n.role && NO_LINE.has(n.role) && !(area && n.role === 'number')) return;
      const text = textOf(n);
      if (SWIPE_NAME.test(name) && key(text).length <= 40) { add('swipe'); return; }
      if (n.runs) {
        if (!flat(text)) return;
        const kind = byWords(text, known, area) ?? (signed && flat(text).length <= 90 ? NAMED.find(([re]) => re.test(name))?.[1] : undefined);
        if (kind) add(asFirm(kind));
        else if ((area || /^(?:footer )?page number$/i.test(name)) && isPageNumber(text, at)) add('page');
        else if (SWIPE_WORDS.test(flat(text))) add('swipe');
        return;
      }
      const beside = (n.children ?? []).map((c) => c.name ?? '');
      for (const c of n.children ?? []) visit(c, { area, hidden, beside });
    };
    for (const c of page.root.children ?? []) visit(c, { area: false, hidden: false, beside: (page.root.children ?? []).map((x) => x.name ?? '') });
    return out;
  });
}

const PAIRS = { person: ['name', 'handle'], firm: ['company', 'website'] } as const;
export const isWords = (k: BrandPartKind): k is keyof BrandWords | 'person' | 'firm' => k in NO_WORDS || k in PAIRS;
export const wordsFor = (k: keyof BrandWords | 'person' | 'firm', w: BrandWords): string => (k in PAIRS ? PAIRS[k as 'person'].map((f) => w[f]).filter(Boolean).join(' ') : w[k as keyof BrandWords]);

/** New words in the look of the old ones. In a text with name and handle each keeps its own look. */
function runsFor(kind: keyof BrandWords | 'person' | 'firm', runs: Run[], words: BrandWords): Run[] {
  const all = runs.map((r) => r.text).join('');
  const [lead, trail] = [/^\s*/.exec(all)![0], /\s*$/.exec(all)![0]];
  if (kind in PAIRS && runs.filter((r) => r.text.trim()).length === 2) {
    const [a, b] = PAIRS[kind as 'person'].map((f) => words[f]);
    const [one, two] = runs.filter((r) => r.text.trim()) as [Run, Run];
    if (a && b) return [{ ...one, text: `${lead}${a} ` }, { ...two, text: `${b}${trail}` }];
  }
  return [{ ...(runs.find((r) => r.text.trim()) ?? runs[0]!), text: `${lead}${wordsFor(kind, words)}${trail}` }];
}

/**
 * The words of the brand on every part that shows them. A part whose words were taken away is hidden and keeps its place;
 * `before` tells the ones that were empty and come back.
 */
export function brandWordOps(parts: BrandPart[], words: BrandWords, before: BrandWords = words): Operation[] {
  return parts.flatMap(({ id, kind, node }): Operation[] => {
    const mark: Operation[] = node.brand === kind ? [] : [{ op: 'set', id, path: 'brand', value: kind }];
    const { runs } = node as ElementNode;
    if (!isWords(kind) || !runs) return mark;
    const to = wordsFor(kind, words);
    if (!to) return [...mark, ...(node.hidden ? [] : [{ op: 'set' as const, id, path: 'hidden', value: true }])];
    return [
      ...mark,
      ...(flat(textOf(node)) === flat(to) ? [] : [{ op: 'setRuns' as const, id, runs: runsFor(kind, runs, words), counted: true as const }]),
      ...(node.hidden && !wordsFor(kind, before) ? [{ op: 'set' as const, id, path: 'hidden', value: undefined }] : []),
    ];
  });
}

/** Shows or hides parts. One inside a hidden box brings the box back too, or it would stay unseen. */
export function shownOps(design: Design, parts: BrandPart[], on: boolean): Operation[] {
  const seen = new Set<string>();
  const set = (id: string, value: true | undefined): Operation[] => (seen.has(id) ? [] : (seen.add(id), [{ op: 'set', id, path: 'hidden', value }]));
  if (!on) return parts.filter((p) => !p.hidden).flatMap((p) => set(p.id, true));
  return parts.filter((p) => p.hidden).flatMap((p) => {
    const chain: Node[] = [];
    const find = (n: Node): boolean => (n.id === p.id || (isElement(n) && (n.children ?? []).some(find))) && !!chain.push(n);
    find(design.pages.find((x) => x.id === p.pageId)!.root);
    return chain.filter((n) => n.hidden).flatMap((n) => set(n.id, undefined));
  });
}

/** The name and handle a carousel carries now, from its marked parts: the agents go on with them. */
export function signedAs(design: Design): { name: string; handle: string } | null {
  const [seen, unseen] = [new Map<BrandPartKind, string>(), new Map<BrandPartKind, string>()];
  const visit = (n: Node, hidden: boolean): void => {
    const off = hidden || !!n.hidden;
    const said = off ? unseen : seen;
    if (n.brand && !said.has(n.brand) && flat(textOf(n))) said.set(n.brand, flat(textOf(n)));
    if (isElement(n)) (n.children ?? []).forEach((c) => visit(c, off));
  };
  design.pages.forEach((p) => visit(p.root, false));
  // What is hidden counts only when nothing else tells whose carousel it is: a name that was taken away is hidden too.
  const said = (['name', 'person', 'company', 'firm'] as const).some((k) => seen.has(k)) ? seen : unseen;
  const person = /^(.*?)(?:\s+(@\S+))?$/.exec(said.get('person') ?? '');
  const firm = /^(.*?)(?:\s+(\S+\.\S+))?$/.exec(said.get('firm') ?? '');
  const name = said.get('name') || person?.[1] || said.get('company') || firm?.[1];
  if (!name) return null;
  const handle = said.get('name') || person?.[1] ? said.get('handle') ?? person?.[2] : said.get('website') ?? firm?.[2];
  return { name: name.slice(0, 40), handle: (handle ?? '').slice(0, 40) };
}
