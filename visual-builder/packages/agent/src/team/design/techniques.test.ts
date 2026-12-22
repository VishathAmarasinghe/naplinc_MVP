import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { themeTokens, type DesignDraft } from '@vb/schema';
import { baseState, branchOf, sampleConcept } from '../../../test/graphState.ts';
import { closeSharedMeasurer, sharedMeasurer, testEnv } from '../../../test/helpers.ts';
import { checkNodeV1 } from '../../nodes/check.ts';
import { convertNode } from '../../nodes/convert.ts';
import { renderPage } from '@vb/renderer';
import { serverRenderCtx } from '../../renderCtx.ts';

/**
 * The drawing examples of the art-direction skill go through the real converter and checks: what the agent is shown must
 * work as it is written, in every theme. VB_TECHNIQUES_DIR=<folder> also writes their pictures, for people to look at.
 */

afterAll(closeSharedMeasurer);

/** About an example alone on a page, not about the example. */
const PAGE_LEVEL = new Set(['fill', 'largestGap', 'typeRatio', 'mustInclude', 'coverItems', 'roundTrip', 'hollowPanel']);

describe('the technique examples of the art-direction skill', async () => {
  const env = await testEnv({ measurer: await sharedMeasurer() });
  const examples = [...env.rt.skills.load('art-direction').body.matchAll(/^([^\n]+):\n```html\n([\s\S]*?)\n```/gm)].map((m) => ({ title: m[1]!, html: m[2]! }));
  afterAll(() => env.cleanup());

  test('there are seven', () => { expect(examples).toHaveLength(7); });

  test.each(examples.flatMap((e, i) => ['night', 'light', 'accent'].map((theme) => ({ ...e, i, theme }))))('$theme: $title', async ({ title, html, i, theme }) => {
    const { rt, projectId } = env;
    const s = baseState(projectId);
    const page = `<div data-name="Page" style="position:relative;width:1080px;height:1350px">${html}</div>`;
    const draft: DesignDraft = { conceptId: 'c1', approach: 'free', tokens: themeTokens(rt.brand, theme), theme, usedFactIds: [], round: 0, pages: [{ id: 'p1', html: page, background: [{ type: 'solid', color: '$bg' }] }] };
    const b = { ...branchOf(sampleConcept()), draft };
    const out = { ...b, ...(await convertNode(rt, s, b)) };
    expect(out.lost, title).toEqual([]);
    const items = (await checkNodeV1(rt, out, s, 'generation', { pixels: true })).items.filter((x) => !PAGE_LEVEL.has(x.check));
    if (process.env.VB_TECHNIQUES_DIR) {
      await mkdir(process.env.VB_TECHNIQUES_DIR, { recursive: true });
      await writeFile(join(process.env.VB_TECHNIQUES_DIR, `${i + 1}-${theme}.png`), await rt.measurer.screenshot(renderPage(out.design!, 'p1', await serverRenderCtx(rt, projectId, 'export'))));
    }
    expect(items.map((x) => `${x.check}: ${x.message}`)).toEqual([]);
  }, 30_000);
});
