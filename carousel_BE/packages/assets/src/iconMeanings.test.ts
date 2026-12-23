// The search on the whole Tabler set with the workspace's synonym map (vb4 P3.1): abstract words from scenarios R1–R12.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, expect, test } from 'vitest';
import { createIconIndex, iconCandidates, type IconIndex } from './icons.ts';

const WORKSPACE = fileURLToPath(new URL('../../../workspace', import.meta.url));
let index: IconIndex;
beforeAll(async () => { index = await createIconIndex(`${WORKSPACE}/icons/tabler`); });
const names = (q: string, n = 3) => iconCandidates(index, q, n).map((x) => x.replace('tabler:', ''));

test('every icon the synonym map names is in the set', () => {
  const map = JSON.parse(readFileSync(`${WORKSPACE}/icons/synonyms.json`, 'utf8')) as Record<string, string[]>;
  expect(Object.entries(map).flatMap(([k, v]) => v.filter((n) => !index.has(n)).map((n) => `${k}: ${n}`))).toEqual([]);
});

test.each([
  ['deploy', 'rocket'], ['deploys', 'rocket'], ['boundary', 'border-outer'], ['seam', 'scissors'],
  ['rollback', 'arrow-back-up'], ['monolith', 'cube'], ['microservices', 'hexagons'], ['code review', 'message-2-code'], ['review', 'eye-check'], ['pull request', 'git-pull-request'],
  ['waiting', 'hourglass'], ['meeting', 'users-group'], ['agenda', 'list-check'], ['habit', 'repeat'], ['standup', 'users-group'],
  ['opinion', 'message-2'], ['launch', 'rocket'], ['postmortem', 'report-search'], ['blameless', 'heart-handshake'], ['root cause', 'plant-2'],
  ['owner', 'user-check'], ['clear', 'eye'], ['consistent', 'repeat'], ['correct', 'circle-check'], ['neck stretch', 'stretching-2'],
])('%s → %s', (query, icon) => { expect(names(query)[0]).toBe(icon); });

test('a phrase of two meanings offers an icon for each', () => {
  expect(names('service boundaries')).toEqual(expect.arrayContaining(['cube', 'border-outer']));
});

test('company logos and struck-through icons do not stand for a meaning unless asked for', () => {
  for (const q of ['meeting', 'chat', 'launch', 'message']) expect(names(q).filter((n) => /^brand-|-off$/.test(n))).toEqual([]);
  expect(names('github')[0]).toBe('brand-github');
  expect(names('no wifi')[0]).toBe('wifi-off');
});

test('an exact icon name is that icon only; a meaning gives up to three close matches', () => {
  expect(names('tabler:key')).toEqual(['key']);
  expect(names('deploy')).toEqual(['rocket', 'cloud-upload', 'upload']);
  expect(names('zzzz')).toEqual([]);
});
