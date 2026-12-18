import { PNG } from 'pngjs';
import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { loopState } from '../../test/state.ts';
import { agentTools } from './registry.ts';
import { screenshotTool } from './screenshot.ts';

afterAll(closeSharedMeasurer);

const corner = (png: Buffer) => { const p = PNG.sync.read(png); return [p.data[(2 * p.width + 2) * 4], p.data[(2 * p.width + 2) * 4 + 1], p.data[(2 * p.width + 2) * 4 + 2]]; };

test('screenshot renders the draft (not the saved design): a draft colour change shows in the PNG pixels', async () => {
  const env = await testEnv();
  try {
    const s = await loopState(env);
    const before = await screenshotTool.run({ pageId: 'p11', detail: 'low', hideText: false }, s);
    expect(corner(before.image!.png)).not.toEqual([255, 0, 0]);
    s.draft.apply([{ op: 'setBackground', pageId: 'p11', layers: [{ type: 'solid', color: '#FF0000' }] }]);
    const after = await screenshotTool.run({ pageId: 'p11', detail: 'low', hideText: false }, s);
    expect(corner(after.image!.png)).toEqual([255, 0, 0]);
  } finally { await env.cleanup(); }
}, 60000);

test('screenshot saves runs/<runId>/shots/1-p1.png and returns the image with the requested detail', async () => {
  const env = await testEnv();
  try {
    const s = await loopState(env, { runId: 'r9' });
    const out = await screenshotTool.run({ pageId: 'p1', detail: 'high', hideText: false }, s);
    expect(out.text).toBe('Screenshot of p1 attached below.');
    expect(out.image).toMatchObject({ detail: 'high', caption: 'p1' });
    expect(out.endTurn).toBe(false);
    expect(s.screenshots).toBe(1);
    const saved = await env.rt.store.readProjectFile(env.projectId, 'runs/r9/shots/1-p1.png');
    expect(saved?.equals(out.image!.png)).toBe(true);
    expect(PNG.sync.read(saved!).width).toBe(1080);
    const index = (await env.rt.store.readProjectFile(env.projectId, 'runs/r9/shots.jsonl'))!.toString('utf8').trim();
    expect(JSON.parse(index)).toEqual({ name: '1-p1.png', pageId: 'p1' });
    expect(screenshotTool.label({ pageId: 'p11', detail: 'low', hideText: false }, s)).toBe('Looking at page 2');
  } finally { await env.cleanup(); }
}, 60000);

test('fifth screenshot in one message returns the limit text and no image', async () => {
  const env = await testEnv();
  try {
    const s = await loopState(env, { screenshots: 4 });
    const out = await screenshotTool.run({ pageId: 'p1', detail: 'low', hideText: false }, s);
    expect(out).toEqual({ text: 'Screenshot limit reached for this message.', image: null, endTurn: false });
  } finally { await env.cleanup(); }
});

test('unknown pageId returns "Page x not found." and no image', async () => {
  const env = await testEnv();
  try {
    const out = await screenshotTool.run({ pageId: 'x', detail: 'low', hideText: false }, await loopState(env));
    expect(out).toEqual({ text: 'Page x not found.', image: null, endTurn: false });
  } finally { await env.cleanup(); }
});

test('agentTools() has screenshot fourth, after check_layout', () => {
  expect(agentTools().map((t) => t.name).slice(0, 4)).toEqual(['read_design', 'read_part', 'check_layout', 'screenshot']);
});
