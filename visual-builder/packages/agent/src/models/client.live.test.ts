import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { PNG } from 'pngjs';
import { z } from 'zod';
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import { ModelsConfigSchema } from '@vb/schema';
import { createModelClient } from './client.ts';

process.loadEnvFile(fileURLToPath(new URL('../../../../.env', import.meta.url)));
const config = ModelsConfigSchema.parse(modelsJson);
const client = createModelClient({ config, trace: { write: async () => {} }, apiKey: process.env.OPENAI_API_KEY });
const ctx = { runId: 'live', projectId: 'live', node: 'chat_agent', promptVersion: 'live' };

describe('live OpenAI', () => {
  test('live: cheap tier returns a structured { ok: boolean } and cost > 0', async () => {
    const { data, cost } = await client.structured(ctx, { schema: z.object({ ok: z.boolean() }).strict(), schemaName: 'ok', system: 'Answer in JSON.', user: 'Is 2 greater than 1? Set ok accordingly.' });
    expect(data.ok).toBe(true);
    expect(cost.usd).toBeGreaterThan(0);
  }, 60000);

  test('live: cheap tier step with one tool returns a tool call for "call the ping tool"', async () => {
    const { message } = await client.step(ctx, {
      system: 'You can call tools.',
      messages: [{ role: 'user', text: 'Call the ping tool with word "hello".', images: [] }],
      tools: [{ name: 'ping', description: 'Ping with a word.', schema: z.object({ word: z.string() }).strict() }],
    });
    expect(message.toolCalls[0]).toMatchObject({ name: 'ping', args: { word: 'hello' } });
  }, 60000);

  test('live: cheap tier sees an image sent in a user message', async () => {
    const png = new PNG({ width: 64, height: 64 });
    for (let i = 0; i < png.data.length; i += 4) { png.data[i] = 220; png.data[i + 1] = 20; png.data[i + 2] = 20; png.data[i + 3] = 255; }
    const { message } = await client.step(ctx, {
      system: 'Answer with one lowercase word.',
      messages: [{ role: 'user', text: 'What colour is this square?', images: [{ png: PNG.sync.write(png), detail: 'low', caption: 'square' }] }],
      tools: [],
    });
    expect(message.text.toLowerCase()).toContain('red');
  }, 60000);
});
