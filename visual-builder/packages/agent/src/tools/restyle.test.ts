import { expect, test } from 'vitest';
import { COST_CAP_USD, type DesignLlm, type ElementNode, type RunEvent } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { Draft } from '../edit/draft.ts';
import { RunBudget } from '../models/budget.ts';
import { restyleTool } from './restyle.ts';
import { textInventory } from './textInventory.ts';
import type { LoopState } from './types.ts';

const BG: DesignLlm['pages'][number]['background'] = [{ type: 'solid', color: '#101820', angle: null, from: null, to: null, gap: null, opacity: null, asset: null, focus: null }];
const restyled = (headline = 'One key opens all your doors', bodyName = 'Body text'): DesignLlm => ({
  pages: [
    { role: 'cover', layoutPlan: 'plan', footerNote: null, blockJson: null, background: BG, html: `<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px 64px 144px;display:grid;place-items:center"><h1 data-name="Headline" data-role="title" style="font-size:120px">${headline}</h1><p data-name="Key label" data-role="label">Your key</p></div>` },
    { role: 'closing', layoutPlan: 'plan', footerNote: null, blockJson: null, background: BG, html: `<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px 64px 144px"><h2 data-name="Closing title" data-role="title">Start with one door</h2><p data-name="${bodyName}" data-role="body">Pick the task you repeat most.<br>Automate that first.</p><span data-name="Badge text" data-role="label">38% faster</span></div>` },
  ],
  usedFactIds: [],
});

const locked = sampleDesign((d) => {
  for (const id of ['n2', 'n16']) {
    const n = (function find(x: { id: string; children?: unknown[] }): ElementNode | undefined {
      if (x.id === id) return x as ElementNode;
      for (const c of (x.children ?? []) as { id: string }[]) { const r = find(c); if (r) return r; }
      return undefined;
    })(d.pages.find((p) => JSON.stringify(p).includes(`"${id}"`))!.root as never);
    n!.locked = ['runs'];
  }
});

function loop(env: TestEnv, events: RunEvent[]): LoopState {
  return {
    rt: env.rt, projectId: env.projectId, runId: 'r1', message: 'restyle it', format: 'carousel', draft: new Draft(env.rt, env.projectId, locked),
    sink: { emit: (e) => events.push(e) }, budget: new RunBudget(COST_CAP_USD.carousel), screenshots: 0, skipped: [], polishing: false,
  };
}

test('restyle saves a new version with identical inventory (S20)', async () => {
  const env = await testEnv({ design: locked, responses: [restyled()], measurer: fakeMeasurer() });
  try {
    const events: RunEvent[] = [];
    const out = await restyleTool.run({ instruction: 'bold editorial, dark' }, loop(env, events));
    expect(out.endTurn).toBe(true);
    const saved = await env.rt.store.loadDesign(env.projectId);
    expect(textInventory(saved)).toEqual(textInventory(locked));
    expect((await env.rt.store.listVersions(env.projectId)).at(-1)).toMatchObject({ author: 'agent', label: 'Restyle: bold editorial, dark' });
    expect(saved.format.kind).toBe('carousel');
    expect(saved.pages).toHaveLength(2);
    expect(saved.tokens).toEqual(locked.tokens);
    // locks carry over by node name; a locked part whose name is gone is reported
    type N = { name?: string; locked?: string[]; children?: unknown[] };
    const named = (n: N, name: string): N | undefined => (n.name === name ? n : ((n.children ?? []) as N[]).map((c) => named(c, name)).find(Boolean));
    expect(named(saved.pages[0]!.root, 'Headline')!.locked).toEqual(['runs']);
    expect(out.text).toContain('Body');
    expect(out.text).toMatch(/version \d+/);
    expect(events.find((e) => e.type === 'ops_applied')).toBeTruthy();
    // the prompt lists the exact texts with their names, and the instruction
    const user = String(env.fake.calls[0]![1]!.content);
    expect(user).toContain('bold editorial, dark');
    expect(user).toMatch(/"Headline"( \[data-role="\w+"\])?: One key opens all your doors/);
    // the design's texts are data (review): inside untrusted_source
    expect(user).toMatch(/<untrusted_source id="design_texts">[^]*"Headline"( \[data-role="\w+"\])?: One key opens all your doors[^]*<\/untrusted_source>/);
    expect(String(env.fake.calls[0]![0]!.content)).toContain('restyle');
  } finally { await env.cleanup(); }
});

test('text changed twice -> nothing saved and the message says so', async () => {
  const env = await testEnv({ design: locked, responses: [restyled('One key opens every door'), restyled('One key, all doors')], measurer: fakeMeasurer() });
  try {
    const before = (await env.rt.store.listVersions(env.projectId)).length;
    const out = await restyleTool.run({ instruction: 'minimal' }, loop(env, []));
    expect(out.text).toContain('Restyle changed some text; not saved');
    expect(out.endTurn).toBe(false);
    expect((await env.rt.store.listVersions(env.projectId)).length).toBe(before);
    const retry = String(env.fake.calls[1]![1]!.content);
    expect(retry).toContain('One key opens all your doors');
    expect(retry).toContain('One key opens every door');
  } finally { await env.cleanup(); }
});

test('restyle refuses while this message already changed the design', async () => {
  const env = await testEnv({ design: locked, responses: [], measurer: fakeMeasurer() });
  try {
    const s = loop(env, []);
    s.draft.apply([{ op: 'set', id: 'n2', path: 'style.font-weight', value: '800' }]);
    const out = await restyleTool.run({ instruction: 'minimal' }, s);
    expect(out.text).toMatch(/^Refused/);
    expect(env.fake.calls).toHaveLength(0);
  } finally { await env.cleanup(); }
});
