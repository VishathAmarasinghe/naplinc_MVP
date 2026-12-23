import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import sampleJson from '../../../schema/fixtures/sample-design.json' with { type: 'json' };
import type { Design } from '@vb/schema';
import { FileStore } from '@vb/store';
import { fileTraceSink, type TraceEntry } from './trace.ts';

test('trace entries append one JSON object per line', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vb-trace-'));
  try {
    const store = new FileStore(root);
    const meta = await store.createProject({ name: 'T', design: sampleJson as unknown as Design });
    const sink = fileTraceSink(store);
    const e: TraceEntry = { at: 'now', node: 'chat_agent', promptVersion: '1', model: 'm', system: 's', user: 'u', output: { a: 1 }, inputTokens: 1, cachedInputTokens: 0, outputTokens: 1, usd: 0, ms: 1, attempt: 1 };
    await sink.write(meta.id, 'r1', e);
    await sink.write(meta.id, 'r1', { ...e, attempt: 2 });
    const lines = (await store.readProjectFile(meta.id, 'runs/r1/trace.jsonl'))!.toString('utf8').trim().split('\n');
    expect(lines.map((l) => JSON.parse(l).attempt)).toEqual([1, 2]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
