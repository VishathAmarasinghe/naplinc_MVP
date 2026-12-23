import type { Hex } from '@vb/schema';

const TOKEN_REF = /\$([a-z][a-z0-9-]*)/g;

/** Replaces every `$name` token reference in a CSS value with `var(--name)`. */
export function resolveValue(value: string): string {
  return value.replace(TOKEN_REF, 'var(--$1)');
}

/** `{ 'font-size': '96px' }` → `font-size:96px`. `extra` declarations come first (forced layout before the node's own style). */
export function styleToCss(style: Record<string, string> | undefined, extra?: Record<string, string>): string {
  const parts: string[] = [];
  for (const [prop, value] of Object.entries(extra ?? {})) parts.push(`${prop}:${resolveValue(value)}`);
  for (const [prop, value] of Object.entries(style ?? {})) parts.push(`${prop}:${resolveValue(value)}`);
  return parts.join(';');
}

/** Declarations joined into one CSS string, skipping empty parts. */
export function joinCss(...parts: string[]): string {
  return parts.filter((p) => p !== '').join(';');
}

/** `--bg:#14122B;--ink:#FFFFFF;…` sorted by token name (code-unit order, so it never depends on locale). */
export function tokensCss(tokens: Record<string, Hex>): string {
  return Object.keys(tokens)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((name) => `--${name}:${tokens[name]}`)
    .join(';');
}
