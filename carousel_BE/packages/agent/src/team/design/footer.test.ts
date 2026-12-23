import { describe, expect, test } from 'vitest';
import type { BrandKit, CopySheet, Design, Fact, Node, Source } from '@vb/schema';
import { tapSlide, text, title, words } from '../../../test/team.ts';
import { designSlide, nextStoryline } from '../storyline.ts';
import { AGENT_FOOTER_NAME, FOOTER_WORD_IDS, footerWords, missingSource, pageCopy, releaseFooterName } from './footer.ts';
import { judgePage } from './gate.ts';

const brand = (showSource = true) => ({ name: 'Naplinc', handle: '@naplinc', footer: { showBrand: true, showSource } }) as BrandKit;
const fact = (id: string, sourceId: string): Fact => ({ id, claim: id, quote: id, sourceId, paragraphId: 'p1', numbers: [], approved: true });
const link: Source = { id: 'web', kind: 'link', url: 'https://example.com/a', publisher: 'Water Board', publishedAt: '2026-03-02', role: 'original', paragraphs: [] };
const notes: Source = { id: 'notes', kind: 'notes', role: 'original', paragraphs: [] };
const sheet = (over: Parameters<typeof words>[0] = {}): CopySheet => designSlide(nextStoryline(words(over), null));
const ctx = (copy: CopySheet, opts: { sources?: Source[]; showSource?: boolean } = {}) => ({
  rt: { brand: brand(opts.showSource) }, s: { copy, sources: opts.sources ?? [link], facts: [fact('f1', 'web'), fact('f2', 'web')] },
}) as never;

let n = 0;
const p = (words: string, over: Partial<Node> = {}) => ({ id: `n${++n}`, tag: 'p', runs: [{ text: words }], ...over }) as Node;
const page = (...children: Node[]): Design => ({ pages: [{ id: 'p1', background: [], root: { id: 'root', tag: 'div', name: 'Page', children } }], claims: [] }) as unknown as Design;
const noReport = { items: [] } as never;

describe('the footer is the design agent\'s: code gives the words and holds the source rule', () => {
  test('words a footer may use: the brand\'s name and handle, and a source line made from the linked sources when the words have none', () => {
    const w = footerWords(ctx(sheet()));
    expect(w.texts.map((t) => [t.id, t.text, t.kind, t.required])).toEqual([
      [FOOTER_WORD_IDS.brand, 'Naplinc', 'small', false], [FOOTER_WORD_IDS.handle, '@naplinc', 'small', false], [FOOTER_WORD_IDS.source, 'Source: Water Board, Mar 2026', 'source', false],
    ]);
    expect(w.sourceLine).toBe('Source: Water Board, Mar 2026');
    expect(w.task).toContain('code adds nothing below it. A footer, or none, is your choice.');
    expect(w.task).toContain('"Naplinc", "@naplinc", and the source line "Source: Water Board, Mar 2026"');
  });

  test('the content agent\'s source line wins: no second one is made; with sources hidden by the brand, there is no source rule', () => {
    const copy = sheet({ slide: { texts: [...tapSlide().texts, text('s1', 'Source: our tap notes', { kind: 'source', required: false, factIds: ['f2'] })] } });
    const w = footerWords(ctx(copy));
    expect(w.texts.map((t) => t.id)).toEqual([FOOTER_WORD_IDS.brand, FOOTER_WORD_IDS.handle]);
    expect(w.sourceLine).toBe('Source: our tap notes');
    expect(w.task).toContain('the source line "Source: our tap notes" (approved words) must be readable');
    const hidden = footerWords(ctx(sheet(), { showSource: false }));
    expect([hidden.sourceLine, hidden.texts.some((t) => t.kind === 'source'), hidden.task.includes('source line')]).toEqual([null, false, false]);
    expect(missingSource(ctx(sheet(), { showSource: false }), page(p('Closed for a day, it saved 40 litres')))).toBeNull();
  });

  test('a page that shows facts from a source says where they come from, anywhere on it; a page without facts, or with facts from notes, need not', () => {
    // A headline that names no fact shows none.
    const c = ctx(sheet({ slide: { title: title('h1', 'One tap feeds three places') } }));
    const fact = p('Closed for a day, it saved 40 litres');
    expect(missingSource(c, page(fact))).toBe('The page shows facts from a source but not where they come from: put the source line "Source: Water Board, Mar 2026" on the page where it can be read (the footer is the usual place).');
    expect(missingSource(c, page(fact, p('Source: Water Board, Mar 2026')))).toBeNull();
    expect(missingSource(c, page(p('One tap feeds three places')))).toBeNull();
    expect(missingSource(ctx(sheet(), { sources: [notes] }), page(fact))).toBeNull();
    // A required approved source line that is missing is the word check's to say.
    expect(missingSource(ctx(sheet({ slide: { texts: [...tapSlide().texts, text('s1', 'Source: our tap notes', { kind: 'source', factIds: ['f2'] })] } })), page(fact))).toBeNull();
  });

  test('the footer words pass the word check like approved words; a made-up footer word does not', () => {
    const c = ctx(sheet());
    const all = [p('One tap feeds three places'), p('Closed for a day, it saved 40 litres'), p('Kitchen'), p('Garden')];
    const ok = judgePage(page(...all, p('Naplinc'), p('@naplinc'), p('Source: Water Board, Mar 2026')), noReport, pageCopy(c));
    expect([ok.blocked, ok.added]).toEqual([[], []]);
    const made = judgePage(page(...all, p('Source: a survey of 2,000 gardeners')), noReport, pageCopy(c));
    expect(made.blocked).toEqual([expect.stringContaining('"Source: a survey of 2,000 gardeners" is not in the approved words')]);
    // Never listed as left out, never required.
    expect(pageCopy(c).texts.filter((t) => Object.values(FOOTER_WORD_IDS).includes(t.id as never)).every((t) => !t.required)).toBe(true);
  });

  test('a part the agent named "Footer" is renamed, so no check skips it as the footer code used to draw; nothing else changes', () => {
    const inner = { id: 'f', tag: 'div', name: 'Footer', children: [p('Naplinc')] } as unknown as Node;
    const d = page(p('One tap feeds three places'), { id: 'g', tag: 'div', name: 'Bottom', children: [inner] } as unknown as Node);
    const out = releaseFooterName(d);
    const names = JSON.stringify(out).match(/"name":"[^"]+"/g);
    expect(names).toEqual(['"name":"Page"', '"name":"Bottom"', `"name":"${AGENT_FOOTER_NAME}"`]);
    const none = page(p('One tap feeds three places'));
    expect(releaseFooterName(none)).toBe(none);
  });
});
