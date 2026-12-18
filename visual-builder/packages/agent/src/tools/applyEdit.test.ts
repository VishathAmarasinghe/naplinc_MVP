import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, nodeById, sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { Draft } from '../edit/draft.ts';
import { RunBudget } from '../models/budget.ts';
import type { LlmOp } from '@vb/schema';
import { applyEditTool } from './applyEdit.ts';
import type { LoopState } from './types.ts';

afterAll(closeSharedMeasurer);

const state = async (env: TestEnv): Promise<LoopState> => ({
  rt: env.rt, projectId: env.projectId, runId: 'r1', message: 'm', format: 'carousel',
  draft: new Draft(env.rt, env.projectId, await env.rt.store.loadDesign(env.projectId)),
  sink: { emit: (e) => env.events.push(e) }, budget: new RunBudget(1), screenshots: 0, skipped: [], polishing: false,
});

test('apply_edit with ops on unknown ids reports them under Skipped as missing; valid ops are applied', async () => {
  const env = await testEnv();
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', ops: [
      { op: 'set', id: 'n404', path: 'style.color', valueJson: '"$accent"' },
      { op: 'set', id: 'n9', path: 'style.color', valueJson: '"$accent"' },
    ] }, s);
    expect(out.text).toMatch(/Applied:\n- Set .* color to \$accent/);
    expect(out.text).toMatch(/Skipped:\n- Skipped: part n404 does not exist/);
    expect(s.draft.ops).toHaveLength(1);
    expect(s.skipped.map((k) => k.reason)).toEqual(['missing']);
    expect(out.image).toBeNull();
    expect(out.endTurn).toBe(false);
    expect(applyEditTool.label({ summary: '', ops: [{ op: 'delete', id: 'a' }] }, s)).toBe('Applying 1 change');
    expect(applyEditTool.label({ summary: '', ops: [{ op: 'delete', id: 'a' }, { op: 'delete', id: 'b' }] }, s)).toBe('Applying 2 changes');
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit on a locked field reports "hand-edited (locked)" and records it in state.skipped', async () => {
  const env = await testEnv({ design: sampleDesign((d) => { nodeById(d, 'n2').locked = ['runs']; }) });
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'Punchier', mark: null, bold: null, italic: null }] }] }, s);
    expect(out.text).toContain('Skipped: Headline text is hand-edited (locked)');
    expect(out.text).not.toContain('Applied:');
    expect(s.skipped.map((k) => k.reason)).toEqual(['locked']);
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit that makes a title overflow lists it under New layout errors; an overflow present before is not listed', async () => {
  const env = await testEnv();
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'huge', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"400px"' }] }, s);
    expect(out.text).toMatch(/New layout errors:\n- <untrusted_source id="checks">.*overflow/s);

    const out2 = await applyEditTool.run({ summary: 'colour', ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] }, s);
    expect(out2.text).toContain('New layout errors');   // still new compared with the message's starting design
    const env2 = await testEnv({ design: sampleDesign((d) => { nodeById(d, 'n2').style = { 'font-size': '400px' }; }) });
    try {
      const s2 = await state(env2);
      const out3 = await applyEditTool.run({ summary: 'colour', ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] }, s2);
      expect(out3.text).not.toContain('New layout errors');
    } finally { await env2.cleanup(); }
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit lists ops with bad JSON under Invalid', async () => {
  const env = await testEnv();
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '{oops' }] }, s);
    expect(out.text).toMatch(/Invalid:\n- .*valueJson is not valid JSON/);
  } finally { await env.cleanup(); }
}, 60000);

test('during polish, setRuns is skipped "Polish keeps the text as it is" and other ops apply', async () => {
  const env = await testEnv();
  try {
    const s = { ...(await state(env)), polishing: true };
    const out = await applyEditTool.run({ summary: 'x', ops: [
      { op: 'setRuns', id: 'n2', runs: [{ text: 'New words', mark: null, bold: null, italic: null }] },
      { op: 'set', id: 'n3', path: 'data.items.0.title', valueJson: '"Rewritten"' },
      { op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"56px"' },
    ] }, s);
    expect(s.draft.ops).toEqual([{ op: 'set', id: 'n2', path: 'style.font-size', value: '56px' }]);
    expect(out.text).toMatch(/Applied:\n- Set Headline font-size to 56px/);
    expect(out.text.match(/Polish keeps the text as it is/g)).toHaveLength(2);
    const outside = await applyEditTool.run({ summary: 'x', ops: [{ op: 'set', id: 'n3', path: 'data.items.0.title', valueJson: '"Rewritten"' }] }, await state(env));
    expect(outside.text).toMatch(/^Applied:/);
  } finally { await env.cleanup(); }
}, 60000);

test('during polish, deleting a text part, clearing block data and adding or removing items are skipped; deleting a decoration applies', async () => {
  const env = await testEnv();
  try {
    const s = { ...(await state(env)), polishing: true };
    const out = await applyEditTool.run({ summary: 'x', ops: [
      { op: 'delete', id: 'n2' },
      { op: 'set', id: 'n3', path: 'data.items', valueJson: 'null' },
      { op: 'set', id: 'n3', path: 'data', valueJson: '{"items":[]}' },
      { op: 'blockItem', id: 'n3', path: 'items', action: 'remove', itemId: 'i20', itemJson: null, afterId: null },
      { op: 'delete', id: 'n7' },
    ] }, s);
    expect(s.draft.ops).toEqual([{ op: 'delete', id: 'n7' }]);
    expect(out.text.match(/Polish keeps the text as it is/g)).toHaveLength(4);
  } finally { await env.cleanup(); }
}, 60000);

test('keeping a highlighted title\'s words but dropping its highlight is refused unless the user asked about highlighting; new words may drop it', async () => {
  const env = await testEnv();
  try {
    const plain: LlmOp = { op: 'setRuns', id: 'n2', runs: [{ text: 'One key opens all your doors', mark: null, bold: null, italic: null }] };
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', ops: [plain] }, s);
    expect(s.draft.ops).toEqual([]);
    expect(out.text).toMatch(/keeps the highlight on "all your doors"/);
    const asked = { ...(await state(env)), message: 'remove the yellow highlight from the title' };
    await applyEditTool.run({ summary: 'x', ops: [plain] }, asked);
    expect(asked.draft.ops).toHaveLength(1);
    // Keeping a highlight (on any words) is fine.
    const kept = await state(env);
    await applyEditTool.run({ summary: 'x', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'One key opens ', mark: null, bold: null, italic: null }, { text: 'every door', mark: 'accent', bold: null, italic: null }] }] }, kept);
    expect(kept.draft.ops).toHaveLength(1);
    // New words are a rewrite, not a lost highlight.
    const rewrite = await state(env);
    await applyEditTool.run({ summary: 'x', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'Every door, one key', mark: null, bold: null, italic: null }] }] }, rewrite);
    expect(rewrite.draft.ops).toHaveLength(1);
  } finally { await env.cleanup(); }
}, 60000);
