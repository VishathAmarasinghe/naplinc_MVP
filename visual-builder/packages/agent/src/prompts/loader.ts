import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadExamples, type DesignExample } from './examples.ts';

export interface PromptLoader {
  load(node: string): { version: string; text: string };
  /** Replace every {{var}}; throws on a placeholder with no value. */
  fill(text: string, vars: Record<string, string>): string;
  /** prompts/examples/*.html, read once. */
  examples(): DesignExample[];
}

const HEADER = /^<!--\s*version:\s*([^|\s]+)\s*\|\s*date:\s*\d{4}-\d{2}-\d{2}\s*\|\s*change:[^>]*-->\r?\n/;

/** Prompts are source files in the repo's prompts/ folder (not workspace data), read once and cached. */
export function createPromptLoader(dir: string): PromptLoader {
  const cache = new Map<string, { version: string; text: string }>();
  let examples: DesignExample[] | null = null;
  return {
    examples() {
      examples ??= loadExamples(join(dir, 'examples'));
      return examples;
    },
    load(node) {
      const hit = cache.get(node);
      if (hit) return hit;
      const raw = readFileSync(join(dir, `${node.replace(/[^\w-]/g, '')}.md`), 'utf8');
      const m = raw.match(HEADER);
      if (!m) throw new Error(`prompts/${node}.md: first line must be the header <!-- version: <n> | date: <YYYY-MM-DD> | change: <text> -->`);
      const p = { version: m[1]!, text: raw.slice(m[0].length) };
      cache.set(node, p);
      return p;
    },
    fill(text, vars) {
      return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, k: string) => {
        if (!(k in vars)) throw new Error(`prompt variable {{${k}}} has no value`);
        return vars[k]!;
      });
    },
  };
}
