/**
 * What people see of an agent's work in the app (plan phase 5): its thinking, the tool it chose with short arguments, and
 * what the tool gave back. Events are recorded in runs/<id>/events.jsonl, so a page's HTML is only counted, never copied.
 */

const LONG = 700;
const RESULT = 1200;
/** Arguments that hold code: shown by their size. */
const CODE = new Set(['html', 'svg', 'css']);
/** The field that names an entry of a list, in this order: a list of directions shows their ideas, of facts their claims. */
const NAMES = ['idea', 'claim', 'text', 'what', 'name', 'question', 'label'];

/** The text, cut to `max` characters with the full length noted. */
export const cut = (t: string, max = LONG): string => (t.length <= max ? t : `${t.slice(0, max - 30).trimEnd()}… (${t.length} characters)`);

const nameOf = (x: unknown): string | null => {
  if (typeof x === 'string') return x;
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const key = NAMES.find((k) => typeof o[k] === 'string' && o[k]);
  return key ? (o[key] as string) : null;
};

function shortValue(key: string, v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string') return CODE.has(key) ? `(${v.length} characters of ${key.toUpperCase()})` : cut(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) {
    if (!v.length) return null;
    const names = v.map(nameOf);
    if (names.every((n): n is string => n !== null)) return cut(v.every((x) => typeof x === 'string') ? names.join(', ') : names.map((n) => `- ${n}`).join('\n'));
    return `${v.length} item${v.length === 1 ? '' : 's'}`;
  }
  return nameOf(v) ?? cut(JSON.stringify(v));
}

/** A tool's arguments for people to read: short texts as they are, long ones cut, code counted, lists by their names. */
export function shortArgs(args: unknown): Record<string, string> {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
    const shown = shortValue(k, v);
    if (shown !== null) out[k] = shown;
  }
  return out;
}

/** What a tool gave back, shortened for the app. */
export const shortResult = (text: string): string => cut(text.trim(), RESULT);

/** The agent's side in an event: 'design-agent' → 'design'. */
export const sideOf = (agent: string): 'content' | 'design' => (agent.startsWith('design') ? 'design' : 'content');
