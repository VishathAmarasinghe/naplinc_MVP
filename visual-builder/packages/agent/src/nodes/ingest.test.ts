import { readFileSync } from 'node:fs';
import { afterAll, expect, test } from 'vitest';
import { SourceSchema } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { FetchError } from '../sources/fetchSource.ts';
import { ingest } from './ingest.ts';

afterAll(closeSharedMeasurer);

const article = readFileSync(new URL('../../fixtures/article.html', import.meta.url), 'utf8');
const serve = (body: string, status = 200): typeof fetch =>
  (async () => new Response(body, { status, headers: { 'content-type': 'text/html' } })) as typeof fetch;

test('ingest writes source.json with s1 and s2 for an extra source', async () => {
  const env = await testEnv();
  try {
    const sources = await ingest(env.rt, {
      kind: 'notes', text: 'We cut support tickets by 38%.\n\n- One inbox\n- Faster replies', format: 'single',
      extraSources: [{ kind: 'notes', text: 'Survey: 62% reuse passwords.', label: 'Survey notes' }],
    }, { projectId: env.projectId, runId: 'r1' });
    expect(sources.map((s) => [s.id, s.kind, s.role])).toEqual([['s1', 'notes', 'unknown'], ['s2', 'notes', 'unknown']]);
    expect(sources[0]!.paragraphs).toHaveLength(3);
    expect(sources[1]!.label).toBe('Survey notes');
    const saved = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'source/source.json'))!.toString('utf8'));
    expect(saved.map((s: unknown) => SourceSchema.parse(s).id)).toEqual(['s1', 's2']);
    const notes = (await env.rt.store.readProjectFile(env.projectId, 'source/notes.md'))!.toString('utf8');
    expect(notes).toContain('We cut support tickets by 38%.');
    expect(notes).toContain('Survey: 62% reuse passwords.');
  } finally { await env.cleanup(); }
});

test('ingest of a link writes the raw page to fetched.html; an idea is one source', async () => {
  const env = await testEnv();
  try {
    const ids = { projectId: env.projectId, runId: 'r1' };
    const [s] = await ingest(env.rt, { kind: 'link', url: 'https://news.example.com/reuse', format: 'single' }, ids, { fetchImpl: serve(article) });
    expect(s!.id).toBe('s1');
    expect(s!.publisher).toBe('Sonar Weekly');
    expect((await env.rt.store.readProjectFile(env.projectId, 'source/fetched.html'))!.toString('utf8')).toBe(article);
    const idea = await ingest(env.rt, { kind: 'idea', text: "Don't reuse passwords", format: 'single' }, ids);
    expect(idea).toEqual([{ id: 's1', kind: 'idea', role: 'unknown', paragraphs: [{ id: 'p1', text: "Don't reuse passwords" }] }]);
  } finally { await env.cleanup(); }
});

test('a link failure throws FetchError and writes no source.json', async () => {
  const env = await testEnv();
  try {
    const p = ingest(env.rt, { kind: 'link', url: 'https://x.example.com/gone', format: 'single' }, { projectId: env.projectId, runId: 'r1' }, { fetchImpl: serve('nope', 404) });
    await expect(p).rejects.toBeInstanceOf(FetchError);
    await expect(p).rejects.toMatchObject({ reason: 'http_404' });
    expect(await env.rt.store.readProjectFile(env.projectId, 'source/source.json')).toBeNull();
  } finally { await env.cleanup(); }
});
