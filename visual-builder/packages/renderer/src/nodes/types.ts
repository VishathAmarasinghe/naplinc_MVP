import type { Hex } from '@vb/schema';
import type { RenderCtx } from '../context.ts';

export type NodeEnv = { ctx: RenderCtx; tokens: Record<string, Hex>; isRoot: boolean; /** Drawn inside the root, before and after its own parts. */ around?: { before: string; after: string } };
