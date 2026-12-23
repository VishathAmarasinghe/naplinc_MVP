import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { CheckItem } from '@vb/schema';
import { formatReplay, replayTargets } from './replay-checks.ts';

test('replayTargets: concept finals as generation (with their family), versions saved by chat edits as edits', async () => {
  const ws = await mkdtemp(join(tmpdir(), 'vb-replay-'));
  try {
    const put = async (path: string, body: unknown) => { await mkdir(join(ws, path, '..'), { recursive: true }); await writeFile(join(ws, path), JSON.stringify(body)); };
    await put('projects/a-proj/concepts/c1/design.json', {});
    await put('projects/a-proj/concepts/c1/concept.json', { direction: { family: 'timeline-path' } });
    await put('projects/a-proj/concepts/c2/concept.json', { direction: { family: 'stacked-rows' } }); // no design: never built
    await put('projects/a-proj/versions/0001.json', {});
    await put('projects/a-proj/versions/0001.meta.json', { author: 'user', label: 'Created' });
    await put('projects/a-proj/versions/0002.json', {});
    await put('projects/a-proj/versions/0002.meta.json', { author: 'agent', label: 'Concept c1: the idea' });
    await put('projects/a-proj/versions/0003.json', {});
    await put('projects/a-proj/versions/0003.meta.json', { author: 'agent', label: 'Use the empty space' });
    await put('projects/b-other/concepts/c1/design.json', {});
    await put('projects/b-other/concepts/c2/design.json', {});
    await put('projects/b-other/concepts/c2/concept.json', { direction: { family: 'hero-number' } }); // v4 (vb4 P2.1)
    const all = await replayTargets(ws);
    expect(all.map((t) => [t.projectId, t.label, t.mode, t.layout])).toEqual([
      ['a-proj', 'concept c1', 'generation', 'timeline-path'],
      ['a-proj', 'version 0003 (Use the empty space)', 'edit', undefined],
      ['b-other', 'concept c1', 'generation', undefined],
      ['b-other', 'concept c2', 'generation', 'hero-number'],
    ]);
    expect((await replayTargets(ws, ['b-ot'])).map((t) => t.projectId)).toEqual(['b-other', 'b-other']);
  } finally { await rm(ws, { recursive: true, force: true }); }
});

test('formatReplay: a line per design, a line per problem, totals by check and severity', () => {
  const item = (check: CheckItem['check'], severity: CheckItem['severity'], message: string): CheckItem => ({ check, severity, pageId: 'p1', nodeId: 'n2', nodeName: 'Card', message });
  const t = (label: string) => ({ projectId: 'proj', label, file: 'x', mode: 'generation' as const, layout: 'grid' });
  const text = formatReplay([
    { target: t('concept c1'), items: [item('hollowPanel', 'error', 'Card is hollow'), item('largestGap', 'error', '150px empty')] },
    { target: t('concept c2'), items: [] },
    { target: t('concept c3'), items: [], error: 'boom' },
  ]);
  expect(text.split('\n')).toEqual([
    'proj · concept c1 · grid · generation: 2 problems',
    '  p1 error hollowPanel: Card is hollow',
    '  p1 error largestGap: 150px empty',
    'proj · concept c2 · grid · generation: clean',
    'proj · concept c3 · grid · generation: could not replay (boom)',
    '',
    '3 designs, 1 flagged: hollowPanel error ×1, largestGap error ×1',
  ]);
});
