import { BLOCK_NAMES, type BlockName } from '@vb/schema';
import { barChart } from './blocks/barChart.ts';
import { beforeAfter } from './blocks/beforeAfter.ts';
import { bigStat } from './blocks/bigStat.ts';
import { chart } from './blocks/chart.ts';
import { compare } from './blocks/compare.ts';
import { dotGrid } from './blocks/dotGrid.ts';
import { numberedList } from './blocks/numberedList.ts';
import { ring } from './blocks/ring.ts';
import { table } from './blocks/table.ts';
import { timeline } from './blocks/timeline.ts';
import { tree } from './blocks/tree.ts';
import { twoColumnBrief } from './blocks/twoColumnBrief.ts';
import type { BlockDef } from './types.ts';

const REGISTRY: Record<BlockName, BlockDef<any>> = {
  bigStat, dotGrid, ring, compare, barChart, timeline, numberedList, beforeAfter, tree, twoColumnBrief,
  chart, table,
};

export class UnknownBlockError extends Error {}

export function getBlock(name: BlockName): BlockDef<unknown> {
  const def = REGISTRY[name];
  if (!def) throw new UnknownBlockError(`unknown block "${name}"`);
  return def;
}

/** The first problem with block data as 'path: message', or null when it is valid. With a design: also whether that design can draw it. */
export function validateBlockData(name: BlockName, data: unknown, design?: string): string | null {
  const def = REGISTRY[name];
  if (!def) return `unknown block "${name}"`;
  const r = def.schema.safeParse(data);
  if (r.success) return design === undefined ? null : def.fits?.(r.data, design) ?? null;
  const issue = r.error.issues[0]!;
  const path = issue.path.join('.');
  const message = issue.code === 'unrecognized_keys' ? `unknown field ${issue.keys.map((k) => `"${k}"`).join(', ')}` : issue.message;
  return path ? `${path}: ${message}` : message;
}

/** The words and numbers a reader sees on a block whose data holds more than that; null when the data says it all. */
export function blockTexts(name: BlockName, data: unknown, design: string): string[] | null {
  const def = REGISTRY[name];
  const r = def?.texts ? def.schema.safeParse(data) : null;
  return r?.success ? def.texts!(r.data, design) : null;
}

/** One paragraph per block for the design prompt. */
export function blockDescriptionsForPrompt(): string {
  return BLOCK_NAMES.map((name) => REGISTRY[name])
    .map((def) => `- ${def!.name} (designs: ${def!.designs.join(', ')}): ${def!.description}`)
    .join('\n');
}
