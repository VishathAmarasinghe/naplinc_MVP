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
 * A fake model script: a JSON list (the queue), or { queue, routes }. A route answers the requests whose messages contain
 * `when`, before the queue; the first route that matches and has an answer wins. Its answer is one entry, given every
 * time (`json`, `text` or `toolCalls`, as in the queue), or `replies`, a list given one by one, after which the route
 * matches nothing more. Routes are for parallel calls (the generation graph's concepts, the two agents' drafts).
 */
export function fakeScriptFromJson(data: unknown): { queue: FakeResponse[]; route: FakeRoute } {
  if (Array.isArray(data)) return { queue: fakeResponsesFromJson(data), route: () => undefined };
  const o = data as { queue?: unknown; routes?: unknown };
  if (!o || typeof o !== 'object' || !Array.isArray(o.routes)) throw new Error('fake model file must hold a JSON list or { queue, routes }');
  const routes = o.routes.map((r, i) => {
    const e = r as { when?: unknown; json?: unknown; text?: unknown; toolCalls?: unknown; replies?: unknown };
    if (typeof e.when !== 'string' || !e.when) throw new Error(`fake model file route ${i}: "when" must be a non-empty string`);
    if (e.replies !== undefined) {
      if (!Array.isArray(e.replies)) throw new Error(`fake model file route ${i}: "replies" must be a list`);
      return { when: e.when, next: fakeResponsesFromJson(e.replies), always: null };
    }
    const always: FakeResponse = e.toolCalls ? fakeResponsesFromJson([{ toolCalls: e.toolCalls, text: e.text }])[0]! : e.json && typeof e.json === 'object' ? e.json : String(e.text ?? '');
    return { when: e.when, next: [] as FakeResponse[], always };
  });
  const text = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
  return {
    queue: fakeResponsesFromJson(o.queue ?? []),
    route: (m) => {
      const all = text(m);
      const r = routes.find((x) => all.includes(x.when) && (x.always !== null || x.next.length));
      return r ? (r.always ?? r.next.shift()) : undefined;
    },
  };
}

/**
 * A script in code (VB_FAKE_ROUTES, e2e): a module whose `route` answers before the JSON file, and whose optional
 * `delay` slows some answers. For flows a list of fixed answers cannot follow, such as the two agents' drafts.
 */
export type FakeRouteModule = { route: FakeRoute; delay?: (messages: BaseMessage[]) => number };

/** One FakeChatModel shared by every tier, scripted from a JSON file (VB_FAKE_MODEL, for e2e tests) and an optional route module. */
export async function fakeChatFactoryFromFile(path: string, extra?: FakeRouteModule): Promise<() => FakeChatModel> {
  const script = fakeScriptFromJson(JSON.parse(await readFile(path, 'utf8')));
  const route: FakeRoute = extra ? (m) => extra.route(m) ?? script.route(m) : script.route;
  const model = new FakeChatModel(script.queue, { usage: { input: 1000, cachedInput: 0, output: 100 }, route, ...(extra?.delay ? { delay: extra.delay } : {}) });
  return () => model;
}
