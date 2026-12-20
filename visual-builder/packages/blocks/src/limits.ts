import { z } from 'zod';
import type { BlockName } from '@vb/schema';
import { BLOCK_NAMES } from '@vb/schema';
import { getBlock } from './registry.ts';

type Limit = { path: string; text: string };

/** Text limits of every string field (shared sub-schemas are listed at every path) in a block's data schema: `title ≤ 24 chars`, `text ≤ 12 words`. */
function textLimits(schema: z.ZodTypeAny, path: string, ancestors: Set<z.ZodTypeAny>, out: Limit[]): void {
  if (ancestors.has(schema)) return; // a recursive schema (tree) is listed once
  const seen = new Set(ancestors).add(schema);
  const words = /^maxWords:(\d+)$/.exec(schema.description ?? '');
  if (words) { out.push({ path, text: `≤ ${words[1]} words` }); return; }
  if (schema instanceof z.ZodString) {
    const max = schema._def.checks.find((c) => c.kind === 'max') as { value: number } | undefined;
    if (max) out.push({ path, text: `≤ ${max.value} chars` });
    return;
  }
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) return textLimits(schema.unwrap(), path, seen, out);
  if (schema instanceof z.ZodEffects) return textLimits(schema.innerType(), path, seen, out);
  if (schema instanceof z.ZodLazy) return textLimits(schema.schema, path, seen, out);
  if (schema instanceof z.ZodArray) return textLimits(schema.element, path, seen, out);
  if (schema instanceof z.ZodObject) {
    for (const [k, v] of Object.entries(schema.shape as Record<string, z.ZodTypeAny>)) {
      if (k === 'id' || k === 'icon') continue;
      textLimits(v, path ? `${path} ${k}` : k, seen, out);
    }
  }
}

const firstSentence = (s: string) => (s.match(/^[^.]*\./)?.[0] ?? s).trim();
const plural = (path: string) => path.replace(/\./g, ' ');
const singular = (path: string) => plural(path).replace(/s\b/g, '');

/** One line for a block: name, what it shows, list sizes and text limits. */
export function blockLimitLine(name: BlockName): string {
  const def = getBlock(name);
  const lists = Object.entries(def.lists).map(([path, l]) => `${plural(path)} ${l.min === l.max ? l.min : `${l.min}–${l.max}`}`);
  const limits: Limit[] = [];
  textLimits(def.schema as z.ZodTypeAny, '', new Set(), limits);
  const listPaths = Object.keys(def.lists).map((p) => p.replace(/\./g, ' '));
  const fields = limits.map((l) => {
    const inList = listPaths.find((p) => l.path.startsWith(`${p} `));
    const label = inList ? `${singular(inList)} ${l.path.slice(inList.length + 1)}` : l.path;
    return `${label} ${l.text}`;
  });
  return `- ${name}: ${firstSentence(def.description)} ${[...lists, ...(def.limitsNote ? [def.limitsNote] : []), ...fields].join('; ')}`.trim();
}

/** `{{blockLimits}}` in the concepts prompt: one line per block, generated from the block schemas. */
export function blockLimitsForPrompt(): string {
  return BLOCK_NAMES.map(blockLimitLine).join('\n');
}
