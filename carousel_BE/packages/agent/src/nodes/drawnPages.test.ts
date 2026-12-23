import { readFile } from 'node:fs/promises';
import { afterAll, describe, expect, test } from 'vitest';
import { apply } from '@vb/ops';
import { renderPage } from '@vb/renderer';
import { readPixels } from '@vb/measure/node';
import { DesignSchema, themeTokens, type CheckItem, type Design, type DesignDraft, type ElementNode, type LostItem, type Node } from '@vb/schema';
import { baseState, branchOf, sampleConcept } from '../../test/graphState.ts';
import { closeSharedMeasurer, testEnv, type TestEnv } from '../../test/helpers.ts';
import { claimRoute } from '../../test/team.ts';
import { exportDesign } from '../export/exportDesign.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import { checkNodeV1 } from './check.ts';
import { convertNode } from './convert.ts';

/** The seven fixes of the two-agent plan (A11): the drawing techniques of a designed page survive, and what cannot is said. */

afterAll(closeSharedMeasurer);

type Drawn = { env: TestEnv; design: Design; lost: LostItem[]; items: CheckItem[]; estimated: CheckItem[]; at: (x: number, y: number) => Promise<number[]> };

async function drawn<T>(file: string, look: (d: Drawn) => Promise<T>): Promise<T> {
  const env = await testEnv({ route: claimRoute() });
  try {
    const s = baseState(env.projectId);
    const html = await readFile(new URL(`../../test/pages/${file}`, import.meta.url), 'utf8');
    const draft: DesignDraft = { conceptId: 'c1', approach: 'free', tokens: themeTokens(env.rt.brand, 'night'), theme: 'night', usedFactIds: [], round: 0, pages: [{ id: 'p1', html, background: [{ type: 'solid', color: '$bg' }] }] };
    const b = { ...branchOf(sampleConcept()), draft };
    const converted = { ...b, ...(await convertNode(env.rt, s, b)) };
    expect(converted.status, converted.reason).toBe('running');
    const design = converted.design!;
    let shot: ReturnType<typeof readPixels> | null = null;
    const at = async (x: number, y: number) => {
      shot ??= readPixels(await env.rt.measurer.screenshot(renderPage(design, 'p1', await serverRenderCtx(env.rt, env.projectId, 'export'))));
      return [...shot.data.subarray((y * shot.width + x) * 4, (y * shot.width + x) * 4 + 3)];
    };
    const check = async (pixels: boolean) => (await checkNodeV1(env.rt, converted, s, 'generation', { pixels })).items;
    return await look({ env, design, lost: converted.lost, items: await check(true), estimated: await check(false), at });
  } finally { await env.cleanup(); }
}

const find = (d: Design, name: string): ElementNode => {
  const walk = (n: Node): Node | null => (n.name === name ? n : ((n as ElementNode).children ?? []).reduce<Node | null>((hit, c) => hit ?? walk(c), null));
  return walk(d.pages[0]!.root) as ElementNode;
};
const TOUCH = new Set(['overflow', 'margin', 'contrast', 'footerClear', 'lineThrough', 'overlap']);

describe('drawing techniques on a page (two-agent plan A11)', () => {
  test('the hand-made page: its glow stays soft and its background gives no false error', async () => {
    await drawn('layers.html', async ({ design, lost, items, at }) => {
      expect(JSON.stringify(design)).toContain('"stop-opacity":"0.55"');
      expect(lost).toEqual([]);
      expect(items.filter((i) => i.severity === 'error' && TOUCH.has(i.check))).toEqual([]);
      // The glow fades out before its edge: a hard disc would jump there (its left edge is at x 280, y 720).
      const [inside, outside] = [await at(300, 500), await at(278, 500)];
      expect(Math.max(...inside.map((v, i) => Math.abs(v - outside[i]!)))).toBeLessThan(6);
      expect((await at(800, 520))[2]).toBeGreaterThan((await at(60, 520))[2]! + 30);
    });
  }, 60_000);

  test('words really too faint over a drawn shape are found, the readable ones beside them are not', async () => {
    await drawn('faint-over-shape.html', async ({ items, estimated }) => {
      const contrast = items.filter((i) => i.check === 'contrast');
      expect(contrast).toEqual([expect.objectContaining({ severity: 'error', nodeName: 'Faint line', message: expect.stringMatching(/^Faint line is hard to read: contrast 1\.[34]:1/) })]);
      // Today's system still judges as before, so that the comparison of the two stays fair.
      expect(estimated.filter((i) => i.check === 'contrast').every((i) => i.estimated)).toBe(true);
    });
  }, 60_000);

  test('a gradient taken from another drawing is reported, because the shape is not painted', async () => {
    await drawn('borrowed-gradient.html', async ({ lost, items }) => {
      expect(lost).toEqual([expect.objectContaining({ kind: 'value', what: 'url(#gold)', where: expect.stringContaining('Coin'), reason: expect.stringContaining("write it in this svg's own defs") })]);
      expect(items).toContainEqual(expect.objectContaining({ check: 'sanitise', message: expect.stringContaining('url(#gold)') }));
    });
  }, 60_000);

  test('a glass card keeps its see-through surface, reads as fine, and survives an edit and the export', async () => {
    await drawn('glass-card.html', async ({ env, design, lost, items, at }) => {
      const card = find(design, 'Card');
      expect(card.style).toMatchObject({ background: 'rgba(255,255,255,0.08)', border: '2px solid rgba(255, 255, 255, 0.18)', 'box-shadow': '0 24px 80px rgba(0,0,0,0.35)' });
      expect(lost).toEqual([]);
      expect(items.filter((i) => i.severity === 'error' && TOUCH.has(i.check))).toEqual([]);
      const edited = apply(design, [{ op: 'set', id: card.id, path: 'style.background-color', value: 'rgba(255, 255, 255, 0.12)' }], { author: 'user' });
      expect(edited.applied).toHaveLength(1);
      expect(DesignSchema.safeParse(edited.design).success).toBe(true);
      const inside = await at(900, 900);
      await env.rt.store.saveVersion(env.projectId, design, { author: 'agent' });
      const out = await exportDesign(env.rt, env.projectId);
      expect(out.ok).toBe(true);
      const saved = await env.rt.store.loadDesign(env.projectId);
      const png = readPixels((await env.rt.store.readProjectFile(env.projectId, `exports/v${saved.version}/page-1.png`))!);
      const i = (900 * png.width + 900) * 4;
      expect([...png.data.subarray(i, i + 3)]).toEqual(inside);
      expect(inside).not.toEqual(await at(30, 900));
    });
  }, 60_000);

  test('gradient text becomes solid text in the theme colour, and the designer is told', async () => {
    await drawn('gradient-text.html', async ({ design, lost, items }) => {
      expect(find(design, 'Headline').runs).toContainEqual(expect.objectContaining({ text: 'less', color: '$accent' }));
      expect(find(design, 'Whole line').style).toEqual(expect.objectContaining({ color: '$accent' }));
      expect(find(design, 'Whole line').style).not.toHaveProperty('background-image');
      expect(lost.filter((l) => l.reason.startsWith('gradient text is not possible'))).toHaveLength(2);
      expect(items.filter((i) => i.check === 'contrast')).toEqual([]);
    });
  }, 60_000);
});
