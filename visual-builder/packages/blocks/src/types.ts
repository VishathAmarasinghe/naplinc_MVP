import type { z } from 'zod';
import type { BlockName, BrandKit, Hex } from '@vb/schema';

/** One editable field for the canvas editor. `list` names the list (a key of `lists`) the field repeats in. */
export type FieldSpec = { path: string; label: string; kind: 'text' | 'number' | 'percent' | 'icon' | 'boolean'; list?: string };

export type BlockEnv = {
  blockId: string;
  tokens: Record<string, Hex>;
  brand: BrandKit;
  icon: (name: string) => string | undefined;
  /** Colours for the block, hex or `$token`. */
  palette: string[];
  /** The width the block was given on the page, in px, when it has one of its own. */
  width?: number;
  /** The block is stretched to the height its page leaves it: rows, panels and plots grow with it. */
  fill?: boolean;
};

export type BlockDef<T> = {
  name: BlockName;
  designs: readonly [string, ...string[]];
  /** One paragraph for the agent. */
  description: string;
  schema: z.ZodType<T>;
  /** Lists inside the data by path (e.g. 'items', 'before.points') with their size limits and item schema. */
  lists: Record<string, { min: number; max: number; item: z.ZodTypeAny }>;
  /** Limits the schema checks in code (refinements), for the concepts prompt's block limits. */
  limitsNote?: string;
  editor: FieldSpec[];
  /** Icons the design draws itself (not from the data), so the browser can fetch them ahead. */
  fixedIcons?: readonly string[];
  /** Valid data, used by tests and the canvas "add block" menu. */
  sample: T;
  /** Why this design cannot draw this (valid) data, in words for the user, or null. */
  fits?(data: T, design: string): string | null;
  /** The words and numbers a reader sees, when the data holds more than that. */
  texts?(data: T, design: string): string[];
  /** Pure: the same input gives the same HTML. Lays out at 100% of the container width. */
  render(data: T, design: string, env: BlockEnv): string;
};
