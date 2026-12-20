import { afterAll, describe, expect, test } from 'vitest';
import { checkId, type CheckItem } from '@vb/schema';
import { cleanDesign, closeSharedMeasurer, nodeById, sampleDesign, testEnv } from '../../test/helpers.ts';
import { CONCEPT_FILE, heldByHand, mayNameProblem, measuredProblems, namedProblems, problemLine } from './problems.ts';

afterAll(closeSharedMeasurer);

const c = (check: CheckItem['check'], nodeId: string, nodeName: string, over: Partial<CheckItem> = {}): CheckItem =>
  ({ check, severity: 'error', pageId: 'p1', nodeId, nodeName, message: `${nodeName} ${check}`, ...over });
const bedside = c('overflow', 'n7', 'Bedside text', { message: 'Bedside text is cut off by 14px', measured: { px: 14 } });
const title = c('overflow', 'n3', 'Title', { message: 'Title text is cut off by 4px' });
const fill = c('fill', 'n9', 'List', { severity: 'warning' });
const widow = c('widow', 'n2', 'Headline', { severity: 'warning' });
const all = [bedside, title, fill, widow];

test('problemLine is id · name · problem · measured; the id of a fill problem is the page\'s, whichever part is lowest', () => {
  expect(problemLine(bedside)).toBe('n7 · Bedside text · overflow error: Bedside text is cut off by 14px · 14px');
  expect(problemLine(c('contrast', 'n1', 'Label', { message: 'm', measured: { ratio: 2.54 } }))).toMatch(/· 2\.54:1$/);
  expect(checkId(bedside)).toBe('overflow:p1:n7');
  expect(checkId(fill)).toBe(checkId({ ...fill, nodeId: 'n99' }));
});

describe('namedProblems', () => {
  test('the words name the kind; a part named or selected narrows it down', () => {
    expect(namedProblems('fix the cut-off text', all)).toEqual([bedside, title]);
    expect(namedProblems('the bedside text is cut off', all)).toEqual([bedside]);
    expect(namedProblems('use the empty space at the bottom', all)).toEqual([fill]);
    expect(namedProblems('there is one word alone on the last line', all)).toEqual([widow]);
    const design = sampleDesign();
    const onKey = c('overflow', 'n9', 'text n9');
    expect(namedProblems('this is cut off', [bedside, onKey], { design, selection: 'n5' })).toEqual([onKey]);
  });

  test('a quoted check message or a problem picked in the app is exactly that one', () => {
    expect(namedProblems('Fix this: "Title text is cut off by 4px"', all)).toEqual([title]);
    expect(namedProblems('Please fix it', all, { picked: ['overflow:p1:n7', 'gone:p1:n1'] })).toEqual([bedside]);
  });

  test('"fix all the problems" means every error; requests that name no problem name none', () => {
    expect(namedProblems('fix all the problems', all)).toEqual([bedside, title]);
    expect(namedProblems('fix the warnings', all)).toEqual(all);
    for (const m of ['make the title yellow', 'leave more empty space at the bottom', 'align the title left']) {
      expect(namedProblems(m, all)).toEqual([]);
      expect(mayNameProblem(m)).toBe(false);
    }
  });
});

test('heldByHand: a lock on the field behind the problem, not any lock', () => {
  const at = (locked: string[]) => sampleDesign((d) => { nodeById(d, 'n5').locked = locked; });
  const key = c('margin', 'n5', 'Key');
  expect(heldByHand(at(['move']), key)).toBe(true);
  expect(heldByHand(at(['style.color']), key)).toBe(false);
  expect(heldByHand(at(['style.color']), { ...key, check: 'contrast' })).toBe(true);
});

test('edits judge gaps by the design\'s own archetype, saved with the project', async () => {
  const env = await testEnv();
  const spaced = cleanDesign((d) => { nodeById(d, 'n12').style!.gap = '200px'; });
  try {
    const gaps = async () => (await measuredProblems(env.rt, env.projectId, spaced, ['p11'])).filter((i) => i.message.includes('empty between'));
    expect(await gaps()).toHaveLength(1);
    await env.rt.store.writeProjectFile(env.projectId, CONCEPT_FILE, JSON.stringify({ archetype: 'big-statement' }));
    expect(await gaps()).toEqual([]);
  } finally { await env.cleanup(); }
}, 60000);
