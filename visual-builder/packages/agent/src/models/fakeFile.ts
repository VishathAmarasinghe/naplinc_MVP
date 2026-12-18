import { readFile } from 'node:fs/promises';
import { FakeChatModel, FakeToolTurn, type FakeResponse } from './fake.ts';

/** Entries: { toolCalls: [{ name, args }], text? } is a tool turn; { json } is a JSON reply (structured output); a string is a final reply. */
export function fakeResponsesFromJson(data: unknown): FakeResponse[] {
  if (!Array.isArray(data)) throw new Error('fake model file must hold a JSON list');
  return data.map((e, i) => {
    if (typeof e === 'string') return e;
    const t = e as { toolCalls?: unknown; text?: unknown; json?: unknown };
    if (t && typeof t === 'object' && 'json' in t && t.json && typeof t.json === 'object') return t.json as FakeResponse;
    if (!t || !Array.isArray(t.toolCalls)) throw new Error(`fake model file entry ${i}: expected a string, { toolCalls, text } or { json }`);
    return new FakeToolTurn(t.toolCalls as { name: string; args: unknown }[], typeof t.text === 'string' ? t.text : '');
  });
}

/** One FakeChatModel shared by every tier, scripted from a JSON file (VB_FAKE_MODEL, for e2e tests). */
export async function fakeChatFactoryFromFile(path: string): Promise<() => FakeChatModel> {
  const model = new FakeChatModel(fakeResponsesFromJson(JSON.parse(await readFile(path, 'utf8'))), { usage: { input: 1000, cachedInput: 0, output: 100 } });
  return () => model;
}
