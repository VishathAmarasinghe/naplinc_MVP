import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, nodeById, sampleDesign, testEnv } from '../../test/helpers.ts';
import { loopState } from '../../test/state.ts';
import { readDesignTool } from './readDesign.ts';
import { readPartTool } from './readPart.ts';

afterAll(closeSharedMeasurer);

test('read_part returns the subtree with locked fields; unknown id returns the not-found text', async () => {
  const env = await testEnv({ design: sampleDesign((d) => { nodeById(d, 'n9').locked = ['runs']; }) });
  try {
    const s = await loopState(env);
    const out = await readPartTool.run({ id: 'n5' }, s);
    const json = JSON.parse(out.text.replace(/^<untrusted_source id="part">/, '').replace(/<\/untrusted_source>$/, ''));
    expect(json.id).toBe('n5');
    expect(json.children.map((c: { id: string }) => c.id)).toEqual(['n6', 'n9']);
    expect(json.children[1].locked).toEqual(['runs']);
    expect(readPartTool.label({ id: 'n5' }, s)).toBe('Looking at Key');
    expect((await readPartTool.run({ id: 'n404' }, s)).text).toBe('Part n404 not found. Use read_design to see the ids.');
  } finally { await env.cleanup(); }
});

test('read_part cuts long strings in a node over 8 KB', async () => {
  const env = await testEnv({ design: sampleDesign((d) => { (nodeById(d, 'n2') as { runs?: { text: string }[] }).runs = [{ text: 'x'.repeat(9000) }]; }) });
  try {
    const out = await readPartTool.run({ id: 'n2' }, await loopState(env));
    expect(out.text.length).toBeLessThan(2000);
    expect(out.text).toContain('x'.repeat(200) + '…');
  } finally { await env.cleanup(); }
});

test('read_design and read_part wrap design text in untrusted_source', async () => {
  const env = await testEnv();
  try {
    const s = await loopState(env);
    expect((await readDesignTool.run({}, s)).text).toMatch(/^<untrusted_source id="design">page p1/);
    expect((await readPartTool.run({ id: 'n2' }, s)).text).toMatch(/^<untrusted_source id="part">\{/);
    expect(readDesignTool.label({}, s)).toBe('Reading the design');
  } finally { await env.cleanup(); }
});
