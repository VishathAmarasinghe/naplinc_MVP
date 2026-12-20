import { afterEach, expect, test, vi } from 'vitest';
import { openClaims, type ClaimCheckLlm, type Design, type Fact, type Node } from '@vb/schema';
import { cleanDesign, nodeById, testEnv, type TestEnv } from '../../test/helpers.ts';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { sampleBrief } from '../../test/graphState.ts';
import type { FakeResponse } from '../models/fake.ts';
import { acceptClaim, claimCheck, claimNote, numberVerdict, readClaimReport, statedNumbers } from './claimCheck.ts';
import { claimTexts, type ClaimText } from './claimTexts.ts';

afterEach(() => vi.restoreAllMocks());

const fact = (id: string, claim: string, quote: string, approved = true): Fact => ({ id, claim, quote, sourceId: 's1', numbers: [], kind: 'factual', approved }) as unknown as Fact;
const F1 = fact('f1', '62% reuse passwords', '62% reuse the same password');
const F2 = fact('f2', 'Screens off 1 hour before bed', 'Put screens away one hour before bed');
const text = (t: string, over: Partial<ClaimText> = {}): ClaimText => ({ partId: 'n1', pageId: 'p1', name: 'Text', text: t, factIds: [], block: false, ...over });
const ctx = { listed: false, items: 0, pages: 1 };
const judge = (t: ClaimText, c = ctx, facts = [F1, F2]) => numberVerdict(t, statedNumbers(t, c), facts)?.verdict ?? null;

test('numbers: without a fact link unsupported, not in the linked quote overstated, in the quote left to the model', () => {
  expect(judge(text('62% reuse passwords'))).toBe('unsupported');
  expect(judge(text('72% reuse passwords', { factIds: ['f1'] }))).toBe('overstated');
  expect(judge(text('62% reuse passwords', { factIds: ['f1'] }))).toBeNull();
  expect(judge(text('Screens off 1 hour before bed', { factIds: ['f2'] }))).toBeNull();
  expect(judge(text('Stop reusing passwords'))).toBeNull();
  // A link to a fact the user removed is no link.
  expect(judge(text('62% reuse passwords', { factIds: ['f1'] }), ctx, [F2])).toBe('unsupported');
});

test('a text with no letters or digits states nothing', () => {
  for (const t of ['••••••••', '→', '—']) expect(judge(text(t))).toBe('framing');
  expect(judge(text('漢字'))).toBeNull();
});

test('a block is held to every approved fact, as its data cannot be marked', () => {
  expect(judge(text('62% · of people', { block: true }))).toBeNull();
  expect(judge(text('63% · of people', { block: true }))).toBe('unsupported');
});

test('list numbers, page markers and the count of the brief\'s items state nothing', () => {
  const list = { listed: true, items: 4, pages: 5 };
  for (const t of ['1', '02', 'Step 3', '1. Dim the lights', '4 evening habits', '2/5', 'Continue to Step 2', 'See page 3']) expect(judge(text(t), list)).toBeNull();
  expect(judge(text('1. Sleep 8 hours'), list)).toBe('unsupported');
  expect(judge(text('4% more sleep'), list)).toBe('unsupported');
  expect(judge(text('Step 9 of the plan'), list)).toBe('unsupported');
  expect(judge(text('2/9'), list)).toBe('unsupported');
  expect(judge(text('1'), ctx)).toBe('unsupported');
});

test('a source line may name the year its source has, and no other', () => {
  const c = { ...ctx, sources: 'Sonar 2026-01-12 2026' };
  expect(judge(text('Source: Sonar, 2026', { role: 'source' }), c)).toBeNull();
  expect(judge(text('Source: Sonar, 2025', { role: 'source' }), c)).toBe('unsupported');
  expect(judge(text('Sonar asked teams in 2026'), c)).toBe('unsupported');
});

test('every text is read: text parts, block data and footer notes; not the footer code draws', () => {
  const d = cleanDesign((x) => {
    x.pages[0]!.footerNote = 'Based on a 2026 survey';
    (x.pages[0]!.root as { children: Node[] }).children.push({ id: 'n90', type: 'element', tag: 'div', name: 'Footer', children: [{ id: 'n91', type: 'text', tag: 'p', runs: [{ text: 'naplinc' }] }] } as unknown as Node);
  });
  const texts = claimTexts(d);
  expect(texts.find((t) => t.partId === 'n2')).toMatchObject({ factIds: ['f1'], block: false });
  expect(texts.find((t) => t.partId === 'p1:footerNote')?.text).toBe('Based on a 2026 survey');
  expect(texts.some((t) => t.block)).toBe(true);
  expect(texts.some((t) => t.partId === 'n91')).toBe(false);
});

/** Page 1's headline and one caption: two texts, so the answers are easy to follow. */
const twoTexts = (headline: string, caption: string): Design => cleanDesign((d) => {
  d.pages = [d.pages[0]!];
  const keep = ['n2', 'n10'].map((id) => nodeById(d, id) as unknown as { runs: unknown });
  keep[0]!.runs = [{ text: headline }];
  keep[1]!.runs = [{ text: caption }];
  (d.pages[0]!.root as { children: unknown[] }).children = keep;
  d.claims = [];
});
const llm = (texts: [string, ClaimCheckLlm['texts'][number]['verdict'], string?][], over: Partial<ClaimCheckLlm> = {}): FakeResponse => ({
  texts: texts.map(([partId, verdict, suggestion]) => ({ partId, verdict, reason: `is ${verdict}`, suggestion: suggestion ?? null })), missingItems: [], mustIncludeMissing: [], ...over,
});
async function withClaims(design: Design, responses: FakeResponse[], fn: (env: TestEnv, check: (d?: Design) => ReturnType<typeof claimCheck>) => Promise<void>, brief = sampleBrief()) {
  const env = await testEnv({ design, responses, measurer: fakeMeasurer() });
  try {
    await env.rt.store.writeProjectFile(env.projectId, 'source/brief.json', JSON.stringify(brief));
    await env.rt.store.writeProjectFile(env.projectId, 'source/facts.json', JSON.stringify({ facts: [F1, F2], dropped: [], conflicts: [] }));
    await fn(env, (d = design) => claimCheck(env.rt, { projectId: env.projectId, runId: 'r1', design: d }));
  } finally { await env.cleanup(); }
}

test('code verdicts stand whatever the model says, and the model is asked only about the rest', () => withClaims(
  twoTexts('90% reuse passwords', 'One password guards nothing'), [llm([['n2', 'supported'], ['n10', 'framing']])],
  async (env, check) => {
    const { report, costs } = await check();
    expect(report.texts.map((t) => [t.partId, t.verdict, t.by])).toEqual([['n2', 'unsupported', 'code'], ['n10', 'framing', 'model']]);
    expect(String(env.fake.calls[0]!.at(-1)!.content)).toContain('Return a verdict for these parts only (code has judged the others): n10.');
    expect(costs).toHaveLength(1);
    expect(openClaims(report).map((t) => t.partId)).toEqual(['n2']);
    expect(await readClaimReport(env.rt, env.projectId)).toEqual(report);
  },
));

test('a text left out of the answer, or a model that fails, is not checked and blocks; the next check asks again', () => withClaims(
  twoTexts('Reuse is a skeleton key', 'One password guards nothing'), [llm([['n2', 'framing']]), new Error('boom'), llm([['n10', 'framing']])],
  async (_env, check) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const open = async () => openClaims((await check()).report).map((t) => [t.partId, t.by]);
    expect(await open()).toEqual([['n10', 'none']]);
    expect(await open()).toEqual([['n10', 'none']]);
    expect(await open()).toEqual([]);
  },
));

test('unchanged words cost nothing; an edited text is asked about alone and loses its acceptance', () => withClaims(
  twoTexts('Reuse doubles your risk', 'One password guards nothing'), [llm([['n2', 'unsupported', 'Reuse spreads the risk'], ['n10', 'framing']]), llm([['n2', 'unsupported']])],
  async (env, check) => {
    await check();
    expect((await acceptClaim(env.rt, env.projectId, 'n2', true))!.texts[0]!.accepted).toBe(true);
    const again = await check();
    expect(openClaims(again.report)).toEqual([]);
    expect(again.costs).toEqual([]);
    expect(env.fake.calls).toHaveLength(1);

    const edited = await check(twoTexts('Reuse triples your risk', 'One password guards nothing'));
    expect(String(env.fake.calls[1]!.at(-1)!.content)).toContain('(code has judged the others): n2.');
    expect(openClaims(edited.report).map((t) => t.partId)).toEqual(['n2']);
    expect(await acceptClaim(env.rt, env.projectId, 'n99', true)).toBeNull();
  },
));

test('missing items come from the model but only as the brief has them; missing terms from code; the note names what to do', () => withClaims(
  twoTexts('Reuse doubles your risk', 'Dim the lights'),
  [llm([['n2', 'unsupported'], ['n10', 'framing']], { missingItems: ['No caffeine', 'Invented item'], mustIncludeMissing: ['lights'] })],
  async (_env, check) => {
    const { report } = await check();
    expect(report).toMatchObject({ missingItems: ['No caffeine'], mustIncludeMissing: ['naplinc.com'] });
    expect(claimNote(report)).toBe('Before you export, edit or accept this text:\n- "Reuse doubles your risk": is unsupported\nNot on the design: "No caffeine".');
  },
  sampleBrief({ items: ['Dim the lights', 'No caffeine'], mustInclude: ['naplinc.com'] }),
));
