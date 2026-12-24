import { expect, test, vi } from 'vitest';
import type { DesignFinding } from '@vb/schema';
import { startRun } from '../../graph/runs.ts';
import { both, claimRoute, cover, designerCalls, draw, edit, FINDING, goBack, LETTER, plan, queuedDesignerCalls, reviewerRoute, said, saveFacts, saveStory, submit, TAP_INPUT, tapPage, teamEnv, write, type TeamEnv } from '../../../test/team.ts';
import type { FakeResponse, FakeRoute } from '../../models/fake.ts';
import { teamGraph } from '../graph.ts';
import type { TeamState } from '../state.ts';

vi.setConfig({ testTimeout: 30_000 });

/** The designer's turn as a loop: goals, a change with an expectation, an honest look at what happened, and the next decision. */

const isReviewer = (m: Parameters<FakeRoute>[0]) => said(m.slice(0, 1)).includes('# Reviewing a design');
async function drafted(turns: FakeResponse[], look: (r: { t: TeamEnv; s: TeamState; read(n: number): string }) => void | Promise<void>, route?: FakeRoute): Promise<void> {
  const t = await teamEnv([saveFacts(), saveStory(), write(LETTER), plan(), ...turns], { designer: 'queue', route: both(...(route ? [route] : []), claimRoute()) });
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'batch', sink: t.sink });
    const s = (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
    // The answer to the n-th call after the plan: what the designer reads before its next one.
    await look({ t, s, read: (n) => queuedDesignerCalls(t)[n + 1]!.slice(-2).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n') });
    expect(t.fake.remaining).toBe(0);
  } finally { await t.cleanup(); }
}
const recolour = (color: string) => edit([{ op: 'set', id: 'n10002', path: 'style.color', valueJson: JSON.stringify(color) }]);

test('every picture is judged against its goals and what the change should do, before the measurements; the record of what was tried stays in view', async () => {
  await drafted([cover(), draw(), recolour('$accent'), goBack(1), submit(), submit()], ({ s, read }) => {
    const first = read(2);
    expect(first).toContain('You expected of this change: "The tap leads and the places are found at once" Did it happen?');
    expect(first).toContain('The goals of p2: (1) says that one tap feeds everything');
    expect(first.indexOf('First judge the picture')).toBeLessThan(first.search(/Nothing blocks it|Blocked:/));
    expect(first).toMatch(/### Where you are\n- p1, at version 1: .*\n- p2, at version 1: v1 The tap leads/);
    // The change is on the record, and how the one before it turned out.
    expect(read(3)).toMatch(/- p2, at version 2: v1 The tap leads[^;]*: better; v2 The proof line stands out/);
    // Going back says that what it leaves was worse.
    expect(read(4)).toMatch(/- p2, at version 1: v1 [^;]*; v2 The proof line stands out[^\n]*: worse/);
    expect(read(4)).toMatch(/Left: \d+ steps, \d whole drawings\. Decide what is worth doing next/);
    expect(s.drafts.c1!.versions.find((v) => v.slideId === 'p2')!.goals).toEqual(['says that one tap feeds everything']);
  });
});

test('another designer looks before a look is finished: it gets the pictures and the goals, never the reasons; then only what is still there', async () => {
  const seen: string[] = [];
  const spy: FakeRoute = (m) => { if (isReviewer(m)) seen.push(said(m)); return undefined; };
  await drafted([cover(), draw(), submit('I left the fields blank on purpose, because the calm page is a deliberate choice here.'), recolour('$accent'), submit()], ({ s, read }) => {
    expect(read(3)).toContain('Not yet: another designer looked at these slides. They saw only the pictures and the goals');
    expect(read(3)).toContain(FINDING);
    // It stays in view while the designer repairs it.
    expect(read(4)).toContain(`The other designer's open points:\n- [P1]`);
    expect(s.drafts.c1!.submitted).toBe(true);
    const first = seen.find((x) => x.includes('Stage: a new look'))!;
    expect(first).toContain('Mode: make');
    expect(first).toContain('says that one tap feeds everything');
    expect(first.match(/image_url/g)!.length).toBeGreaterThanOrEqual(2);
    expect(seen.join('\n')).not.toContain('left the fields blank on purpose');
    expect(seen.some((x) => x.includes('Your earlier findings') && x.includes(FINDING))).toBe(true);
    // Every slide and the finished carousel are looked at too.
    expect(seen.some((x) => x.includes('Stage: one more slide'))).toBe(true);
    expect(seen.some((x) => x.includes('Stage: the whole carousel'))).toBe(true);
  }, spy);
});

test('a designer who disagrees after looking may keep the slides; when nobody can look, it takes one hard look itself', async () => {
  await drafted([cover(), draw(), submit(), submit('I looked at the tap again: its pipes do reach both places, so the point is not true and I keep it.')], ({ s }) => {
    expect(s.drafts.c1).toMatchObject({ submitted: true, refusedSubmits: 1, used: { p1: 1, p2: 1 } });
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const broken: FakeRoute = (m) => (isReviewer(m) ? 'not json' : undefined);
    await drafted([cover(), draw(), submit(), submit()], ({ s, read }) => {
      expect(read(3)).toContain('Not yet: one hard look first.');
      expect(s.drafts.c1!.submitted).toBe(true);
    }, broken);
  } finally { warn.mockRestore(); }
});

test('what the other designer still saw on a single slide reaches the final review', async () => {
  const point: DesignFinding = { priority: 'P1', pageId: 'p3', partId: null, problem: 'The bucket is an empty box', fix: 'Draw the water in it.', needsUser: false };
  const never: FakeRoute = (m) => (isReviewer(m) && said(m).includes('Stage: one more slide') && said(m).includes('p3 (content)')
    ? { slides: [], character: 'not_asked', scores: { hierarchy: 3, focus: 2, balance: 3, typography: 3, spacing: 3, polish: 2 }, findings: [point], summary: 'An empty box.' } : reviewerRoute(m));
  await drafted([cover(), draw({ html: tapPage() }), submit(), submit()], ({ t }) => {
    const polish = designerCalls(t).map((m) => said(m)).find((x) => x.includes('Final review of direction c1'))!;
    expect(polish).toMatch(/- p3: .*Another designer still saw: \[P1\] p3: The bucket is an empty box/);
  }, never);
});
