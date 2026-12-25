import { afterAll, expect, test } from 'vitest';
import { cleanDesign, closeSharedMeasurer, nodeById, sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { Draft } from '../edit/draft.ts';
import { RunBudget } from '../models/budget.ts';
import type { LlmOp } from '@vb/schema';
import { applyEditTool } from './applyEdit.ts';
import type { LoopState } from './types.ts';

afterAll(closeSharedMeasurer);

const state = async (env: TestEnv): Promise<LoopState> => ({
  rt: env.rt, projectId: env.projectId, runId: 'r1', message: 'm',
  draft: new Draft(env.rt, env.projectId, await env.rt.store.loadDesign(env.projectId)),
  sink: { emit: (e) => env.events.push(e) }, budget: new RunBudget(1), screenshots: 0, skipped: [], polishing: false,
});

test('apply_edit with ops on unknown ids reports them under Skipped as missing; valid ops are applied', async () => {
  const env = await testEnv();
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', asked: null, ops: [
      { op: 'set', id: 'n404', path: 'style.color', valueJson: '"$accent"' },
      { op: 'set', id: 'n17', path: 'style.color', valueJson: '"$accent"' },
    ] }, s);
    expect(out.text).toMatch(/Applied:\n- Set .* color to \$accent/);
    expect(out.text).toMatch(/Skipped:\n- Skipped: part n404 does not exist/);
    expect(s.draft.ops).toHaveLength(1);
    expect(s.skipped.map((k) => k.reason)).toEqual(['missing']);
    expect(out.image).toBeNull();
    expect(out.endTurn).toBe(false);
    expect(applyEditTool.label({ summary: '', asked: null, ops: [{ op: 'delete', id: 'a' }] }, s)).toBe('Applying 1 change');
    expect(applyEditTool.label({ summary: '', asked: null, ops: [{ op: 'delete', id: 'a' }, { op: 'delete', id: 'b' }] }, s)).toBe('Applying 2 changes');
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit on a locked field reports "hand-edited (locked)" and records it in state.skipped', async () => {
  const env = await testEnv({ design: sampleDesign((d) => { nodeById(d, 'n2').locked = ['runs']; }) });
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'Punchier', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }] }, s);
    expect(out.text).toContain('Skipped: Headline text is hand-edited (locked)');
    expect(out.text).not.toContain('Applied:');
    expect(s.skipped.map((k) => k.reason)).toEqual(['locked']);
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit that makes a title overflow lists it under New layout errors; an overflow present before is not listed', async () => {
  const env = await testEnv();
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'wide', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.width', valueJson: '"1400px"' }] }, s);
    expect(out.text).toMatch(/New layout errors:\n- <untrusted_source id="checks">.*overflow/s);

    const out2 = await applyEditTool.run({ summary: 'colour', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] }, s);
    expect(out2.text).toContain('New layout errors');   // still new compared with the message's starting design
    const env2 = await testEnv({ design: sampleDesign((d) => { nodeById(d, 'n2').style = { 'font-size': '400px' }; }) });
    try {
      const s2 = await state(env2);
      const out3 = await applyEditTool.run({ summary: 'colour', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] }, s2);
      expect(out3.text).not.toContain('New layout errors');
    } finally { await env2.cleanup(); }
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit undoes a whole call that pushes parts into the footer zone, and says why (SYSTEM-CHANGES §5)', async () => {
  // A classic page: code drew its footer, which keeps the zone.
  const env = await testEnv({
    design: sampleDesign((d) => {
      d.pages[0]!.root.children!.push({ id: 'n80', tag: 'div', name: 'Footer', role: 'group', style: { position: 'absolute', left: '64px', right: '64px', bottom: '64px', display: 'flex' }, children: [{ id: 'n81', tag: 'p', role: 'brand', name: 'Brand', style: { 'font-size': '22px' }, runs: [{ text: 'Your brand' }] }] });
      d.nextId = 82;
    }),
  });
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'huge', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"400px"' }] }, s);
    expect(out.text).toContain('Rejected, nothing from this call was applied: footer is managed by code; set footerNote instead');
    expect(out.text).toMatch(/footer zone \(y 1206–1286\)/);
    expect(s.draft.changed).toBe(false);
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit refuses ops on the footer and sets a page footerNote instead', async () => {
  const env = await testEnv({
    design: sampleDesign((d) => {
      d.pages[0]!.root.children!.push({ id: 'n80', tag: 'div', name: 'Footer', role: 'group', style: { position: 'absolute', left: '64px', right: '64px', bottom: '64px', display: 'flex' }, children: [{ id: 'n81', tag: 'p', role: 'brand', name: 'Brand', style: { 'font-size': '22px' }, runs: [{ text: 'Your brand' }] }] });
      d.nextId = 82;
    }),
  });
  try {
    const s = await state(env);
    const out = await applyEditTool.run({
      summary: 'footer', asked: null, ops: [
        { op: 'setRuns', id: 'n81', runs: [{ text: 'Mine', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] },
        { op: 'delete', id: 'n80' },
        { op: 'move', id: 'n9', parentId: 'n80', afterId: null },
        { op: 'set', id: 'p1', path: 'footerNote', valueJson: '"Save this for later"' },
      ],
    }, s);
    expect(out.text.match(/footer is managed by code; set footerNote instead/g)).toHaveLength(3);
    expect(out.text).toContain('Set the footer note of');
    expect(s.draft.design.pages[0]!.footerNote).toBe('Save this for later');
    const bad = await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'set', id: 'p1', path: 'background', valueJson: '"x"' }] }, s);
    expect(bad.text).toContain('the only path to set on a page is footerNote');
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit lists ops with bad JSON under Invalid', async () => {
  const env = await testEnv();
  try {
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '{oops' }] }, s);
    expect(out.text).toMatch(/Invalid:\n- .*valueJson is not valid JSON/);
  } finally { await env.cleanup(); }
}, 60000);

test('during polish, setRuns is skipped "Polish keeps the text as it is" and other ops apply', async () => {
  const env = await testEnv();
  try {
    const s = { ...(await state(env)), polishing: true };
    const out = await applyEditTool.run({ summary: 'x', asked: null, ops: [
      { op: 'setRuns', id: 'n2', runs: [{ text: 'New words', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] },
      { op: 'set', id: 'n3', path: 'data.items.0.title', valueJson: '"Rewritten"' },
      { op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"56px"' },
    ] }, s);
    expect(s.draft.ops).toEqual([{ op: 'set', id: 'n2', path: 'style.font-size', value: '56px' }]);
    expect(out.text).toMatch(/Applied:\n- Set Headline font-size to 56px/);
    expect(out.text.match(/Polish keeps the text as it is/g)).toHaveLength(2);
    const outside = await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'set', id: 'n3', path: 'data.items.0.title', valueJson: '"Rewritten"' }] }, await state(env));
    expect(outside.text).toMatch(/^Applied:/);
  } finally { await env.cleanup(); }
}, 60000);

test('during polish, deleting a text part, clearing block data and adding or removing items are skipped; deleting a decoration applies', async () => {
  const env = await testEnv();
  try {
    const s = { ...(await state(env)), polishing: true };
    const out = await applyEditTool.run({ summary: 'x', asked: null, ops: [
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
    const plain: LlmOp = { op: 'setRuns', id: 'n2', runs: [{ text: 'One key opens all your doors', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] };
    const s = await state(env);
    const out = await applyEditTool.run({ summary: 'x', asked: null, ops: [plain] }, s);
    expect(s.draft.ops).toEqual([]);
    expect(out.text).toMatch(/keeps the highlight on "all your doors"/);
    const asked = { ...(await state(env)), message: 'remove the yellow highlight from the title' };
    await applyEditTool.run({ summary: 'x', asked: null, ops: [plain] }, asked);
    expect(asked.draft.ops).toHaveLength(1);
    // Keeping a highlight (on any words) is fine.
    const kept = await state(env);
    await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'One key opens ', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }, { text: 'every door', mark: 'accent', bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }] }, kept);
    expect(kept.draft.ops).toHaveLength(1);
    // New words are a rewrite, not a lost highlight.
    const rewrite = await state(env);
    await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'Every door, one key', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }] }, rewrite);
    expect(rewrite.draft.ops).toHaveLength(1);
  } finally { await env.cleanup(); }
}, 60000);

test('apply_edit warns when one text of a role ends up at another size; changing the whole role does not (SYSTEM-CHANGES §10)', async () => {
  // Two labels of one size on one page: the cover and the closing page may differ from each other (vb4 P7.1).
  const env = await testEnv({ design: cleanDesign((d) => {
    for (const id of ['n9', 'n2']) Object.assign(nodeById(d, id), { role: 'label', style: { 'font-size': '28px', 'font-weight': '400' } });
    (nodeById(d, 'n9') as { runs?: unknown[] }).runs = [{ text: 'Your key' }];
  }) });
  try {
    const sized = (ids: string[], px: number) => ({ summary: 'x', asked: null, ops: ids.map((id) => ({ op: 'set' as const, id, path: 'style.font-size', valueJson: `"${px}px"` })) });
    const one = await applyEditTool.run(sized(['n9'], 34), await state(env));
    expect(one.text).toMatch(/Warning, roleConsistency: [^\n]*\n- <untrusted_source id="checks">p\d+: n(9|2) · .* \(label\) is \d+px weight 400; other label texts are \d+px weight 400/);
    const both = await applyEditTool.run(sized(['n9', 'n2'], 34), await state(env));
    expect(both.text).not.toContain('roleConsistency');
    const colour = await applyEditTool.run({ summary: 'x', asked: null, ops: [{ op: 'set', id: 'n9', path: 'style.color', valueJson: '"$accent"' }] }, await state(env));
    expect(colour.text).not.toContain('roleConsistency');
  } finally { await env.cleanup(); }
}, 60000);
