import type { BaseMessage } from '@langchain/core/messages';
import type { CopyText, FactsLlm, RunEvent, SaveCopyArgs } from '@vb/schema';
import { FakeToolTurn, type FakeResponse, type FakeRoute } from '../src/models/fake.ts';
import { fakeMeasurer } from './fakeMeasurer.ts';
import { testEnv, type TestEnv } from './helpers.ts';

/** The two-agent system in tests: scripted turns of the content agent on one small input. */

export const TAP_NOTES = 'One tap feeds the kitchen, the bath and the garden.\n\nWe closed it for a day and saved 40 litres.';
export const TAP_INPUT = { kind: 'notes' as const, text: TAP_NOTES, format: 'single' as const };

export const text = (id: string, words: string, over: Partial<CopyText> = {}): SaveCopyArgs['headline'] => ({ id, text: words, kind: 'item', required: true, factIds: [], note: '', ...over });

export const words = (over: Partial<SaveCopyArgs> = {}): SaveCopyArgs => ({
  audience: 'People who own a garden', coreMessage: 'One closed tap saves water in three places.', angle: 'one tap, three places', tone: 'plain, calm',
  contentShape: 'opinion', topicTags: ['Water'], headline: text('h1', 'One tap feeds three places', { kind: 'headline' }), headlineOptions: [],
  texts: [text('t1', 'Closed for a day, it saved 40 litres', { factIds: ['f2'] }), text('l1', 'Kitchen', { kind: 'label' }), text('l2', 'Garden', { kind: 'label' })],
  groups: [{ name: 'places', textIds: ['l1', 'l2'], note: 'what the tap feeds' }],
  showable: [{ what: 'One tap with a pipe to each place', labelIds: ['l1', 'l2'], factIds: ['f1'], note: 'shows the reach of one tap' }],
  callToAction: null, mustInclude: ['40 litres'], priorities: 'The one tap first. The litres may be small.', ...over,
});

export const facts = (over: Partial<FactsLlm> = {}): FactsLlm => ({
  facts: [
    { claim: 'One tap feeds three places', quote: 'One tap feeds the kitchen, the bath and the garden.', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'A closed day saved 40 litres', quote: 'We closed it for a day and saved 40 litres.', sourceId: 's1', paragraphId: 'p2' },
  ],
  conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }], ...over,
});

export const LETTER = 'This is for people with a garden who never think about their main tap. The surprise is that one tap feeds everything, so I would show the tap in the middle with a pipe to each place. The litres are proof, not the point, and may be small.';

export const turn = (name: string, args: unknown, thinking = '') => new FakeToolTurn([{ name, args }], '', thinking);
export const saveFacts = (over?: Partial<FactsLlm>) => turn('save_facts', facts(over));
export const saveCopy = (over?: Partial<SaveCopyArgs>) => turn('save_copy', words(over));
export const write = (message = LETTER) => turn('message_designer', { message });

export const said = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
/** The claim check: `flag` names the text ids it refuses; everything else claims nothing. */
export const claimRoute = (flag: Record<string, string> = {}): FakeRoute => (m) => {
  const all = said(m);
  if (!all.includes('You check the words of one social post design')) return undefined;
  const ids = /for these parts only \(code has judged the others\): ([^\n]*)\./.exec(all)![1]!.split(', ');
  return { texts: ids.map((partId) => ({ partId, reason: flag[partId] ?? 'makes no claim', verdict: flag[partId] ? 'unsupported' : 'framing', suggestion: null })), missingItems: [], mustIncludeMissing: [] };
};

export type TeamEnv = TestEnv & { sink: { emit(e: RunEvent): void } };
export async function teamEnv(queue: FakeResponse[], opts: { route?: FakeRoute; workspace?: string } = {}): Promise<TeamEnv> {
  const e = await testEnv({ responses: queue, measurer: fakeMeasurer(), route: opts.route ?? claimRoute(), ...(opts.workspace ? { workspace: opts.workspace } : {}) });
  return { ...e, sink: { emit: (ev) => { e.events.push(ev); } } };
}
/** The model calls of the content agent, without the claim check's. */
export const agentCalls = (e: TestEnv) => e.fake.calls.filter((m) => said(m).includes('content strategist and editor of a small design studio'));
