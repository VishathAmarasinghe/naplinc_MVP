import { readFile } from 'node:fs/promises';
import type { BaseMessage } from '@langchain/core/messages';
import { FakeChatModel, FakeToolTurn, type FakeResponse, type FakeRoute } from './fake.ts';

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

/**
 * A fake model script: a JSON list (the queue), or { queue, routes } where each route { when, json | text } answers
 * every request whose messages contain `when` (the generation graph's parallel calls), before the queue.
 */
export function fakeScriptFromJson(data: unknown): { queue: FakeResponse[]; route: FakeRoute } {
  if (Array.isArray(data)) return { queue: fakeResponsesFromJson(data), route: () => undefined };
  const o = data as { queue?: unknown; routes?: unknown };
  if (!o || typeof o !== 'object' || !Array.isArray(o.routes)) throw new Error('fake model file must hold a JSON list or { queue, routes }');
  const routes = o.routes.map((r, i) => {
    const e = r as { when?: unknown; json?: unknown; text?: unknown };
    if (typeof e.when !== 'string' || !e.when) throw new Error(`fake model file route ${i}: "when" must be a non-empty string`);
    const reply: FakeResponse = e.json && typeof e.json === 'object' ? e.json : String(e.text ?? '');
    return { when: e.when, reply };
  });
  const text = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
  return {
    queue: fakeResponsesFromJson(o.queue ?? []),
    route: (m) => {
      const all = text(m);
      return routes.find((r) => all.includes(r.when))?.reply;
    },
  };
}

/** One FakeChatModel shared by every tier, scripted from a JSON file (VB_FAKE_MODEL, for e2e tests). */
export async function fakeChatFactoryFromFile(path: string): Promise<() => FakeChatModel> {
  const script = fakeScriptFromJson(JSON.parse(await readFile(path, 'utf8')));
  const model = new FakeChatModel(script.queue, { usage: { input: 1000, cachedInput: 0, output: 100 }, route: script.route });
  return () => model;
}
