import type { AIMessage, BaseMessage } from '@langchain/core/messages';
import type { FakeResponse } from '../../../../packages/agent/src/models/fake.ts';
import { claimRoute, directions, draw, facts, LETTER, pageOf, REVIEW, said, stageOf, style, tapPage, title, turn, words } from '../../../../packages/agent/test/team.ts';

/**
 * The two agents for the e2e tests (VB_FAKE_ROUTES, plan phase 5): a content agent that saves the facts and the storyline and
 * writes to the designer; a designer that plans three looks, draws two slides of each, asks the content agent once in
 * look 1, submits, and draws the other slides of the picked one; a final review slow enough to stop by hand. Every step carries a thinking summary, as the real model's do.
 */

const isContent = (m: BaseMessage[]) => said(m.slice(0, 1)).includes('content strategist and editor of a small design studio');
const isDesigner = (m: BaseMessage[]) => said(m.slice(0, 1)).includes('You are a Senior Art Director and Lead Visual Designer');
const textOf = (x: BaseMessage) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content));

/** The tools the agent called after the last human message that passes `at` (the whole conversation when none does). */
function callsAfter(m: BaseMessage[], at: (text: string) => boolean): string[] {
  let i = m.length - 1;
  while (i >= 0 && !(m[i]!.getType() === 'human' && at(textOf(m[i]!)))) i--;
  return m.slice(i + 1).filter((x) => x.getType() === 'ai').flatMap((x) => ((x as AIMessage).tool_calls ?? []).map((c) => c.name));
}

export const ASK = 'Draft 1 is drawn: the tap leads and both places sit on the right. The proof line under them runs the full width and reads like a footnote. I tried it larger, but then it fights the headline. Could the proof be shorter, about six words, so it can sit beside the tap?';
export const ANSWER = 'Yes, keep the meaning and the exact litres: use "A closed day saved 40 litres". It is the same fact, so nothing new needs checking. Keep the tap first; the proof can stay small.';
/** Not a phrase of the prompts or skills (the art-direction skill has "One tap, three places" as an example). */
export const SHORT_HEADLINE = 'Three places, one tap';

/** The pages of every look; slide 2 has the approved headline (shorter after the user's comment), without a coloured mark, which fails contrast on one theme. */
const pageFor = (m: BaseMessage[], slideId: string) => (slideId === 'p2' ? tapPage({ headline: said(m).includes(SHORT_HEADLINE) ? SHORT_HEADLINE : 'One tap feeds three places' }) : pageOf(slideId));

function content(m: BaseMessage[]): FakeResponse {
  const last = [...m].reverse().find((x) => x.getType() === 'human');
  const asked = last ? /from the designer, working on direction/.test(textOf(last)) : false;
  if (asked) return turn('message_designer', { message: ANSWER }, 'The designer needs a shorter proof. The litres must stay exact, and the fact behind it does not change, so I can say yes without a new fact.');
  const done = callsAfter(m, () => true);
  const everFacts = m.some((x) => x.getType() === 'ai' && ((x as AIMessage).tool_calls ?? []).some((c) => c.name === 'save_facts'));
  if (!done.length && !everFacts) return turn('save_facts', facts(), 'The notes give two facts with exact quotes: one tap feeds three places, and a closed day saved 40 litres.');
  if (!done.length || done.at(-1) === 'save_facts') {
    // After the user's comment the headline gets shorter.
    const comment = said(m).includes('Make the headline shorter');
    return turn('save_storyline', comment ? words({ slide: { title: title('h1', SHORT_HEADLINE, { factIds: ['f1'] }) } }) : words(), comment ? 'The user wants a shorter headline; the rest stays as approved.' : 'One idea leads: one tap feeds everything. The litres are proof, not the point.');
  }
  return turn('message_designer', { message: LETTER }, 'The storyline is saved. Now the designer needs to know what matters most and why.');
}

function designer(m: BaseMessage[]): FakeResponse {
  const { stage, concept, slide } = stageOf(m);
  if (stage === 'directions') return turn('plan_directions', directions([{ style: style({ running: { kind: 'edge', decoration: 'ring', color: 'accent2', opacity: 0.25, y: 1040, size: 300 } }) }]), 'Three ways to show one tap feeding three places: a diagram, the number, and a before and after.');
  if (stage === 'polish') {
    const calls = callsAfter(m, (t) => t.includes(`Final review of direction ${concept}`));
    if (calls.filter((c) => c === 'find_icon').length < 6) return turn('find_icon', { query: 'water tap' }, 'A small icon beside each place could make the places quicker to find. Let me see what there is.');
    return turn('submit_design', { review: REVIEW }, 'The slides belong together, and nothing left would make them clearer.');
  }
  const calls = callsAfter(m, (t) => /Now make this one direction|of the look the user picked/.test(t));
  const next = (stage === 'slide' ? [slide!] : ['p1', 'p2'])[calls.filter((c) => c === 'draw_page').length];
  if (next) {
    const made = draw({ slideId: next, html: pageFor(m, next) });
    return turn('draw_page', made.calls[0]!.args, `I draw ${next} from the style sheet: the title in its place, one large drawing under it, the footer last.`);
  }
  if (stage === 'draft' && concept === 'c1' && !calls.includes('message_content')) return turn('message_content', { slideId: 'p2', message: ASK, attachParts: [] }, 'The proof line is the weak part. Shorter words would let it sit beside the tap, but the words belong to the content agent.');
  return turn('submit_design', { review: REVIEW }, 'The page reads in two seconds and nothing is cut. I submit it.');
}

const claims = claimRoute();

/** The claim check of a two-agent run names the parts it asks about; others (chat edits, the classic steps) go to fake-edit.json. */
const teamClaimCheck = (m: BaseMessage[]) => /for these parts only \(code has judged the others\): [^\n]*\./.test(said(m));

export const route = (m: BaseMessage[]): FakeResponse | undefined => {
  if (isContent(m)) return content(m);
  if (isDesigner(m)) return designer(m);
  return teamClaimCheck(m) ? claims(m) : undefined;
};

/** The polish is slow, so a person (the test) can stop it: 1.2 s per step, about 8 s in all. */
export const delay = (m: BaseMessage[]): number => (isDesigner(m) && stageOf(m).stage === 'polish' ? 1200 : 0);
