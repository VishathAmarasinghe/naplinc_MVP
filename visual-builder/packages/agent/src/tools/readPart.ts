import { findNode } from '@vb/ops';
import { ReadPartArgsSchema, type Node, type ReadPartArgs } from '@vb/schema';
import { untrusted } from '../prompts/untrusted.ts';
import { partLabel } from './outline.ts';
import { textOutput, type AgentTool } from './types.ts';

const NODE_CAP = 8 * 1024;
const STRING_CAP = 200;

const cutStrings = (v: unknown): unknown => {
  if (typeof v === 'string') return v.length > STRING_CAP ? v.slice(0, STRING_CAP) + '…' : v;
  if (Array.isArray(v)) return v.map(cutStrings);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cutStrings(x)]));
  return v;
};

/** The subtree as plain data; a node whose own JSON (children excluded) is over 8 KB has its long strings cut. */
export function capped(n: Node): unknown {
  const { children, ...own } = n as Node & { children?: Node[] };
  const body = JSON.stringify(own).length > NODE_CAP ? (cutStrings(own) as object) : own;
  return children ? { ...body, children: children.map(capped) } : body;
}

export const readPartTool: AgentTool<ReadPartArgs> = {
  name: 'read_part',
  description: 'Read one part of the working design as JSON (styles, text runs, children, locked fields) before editing it.',
  schema: ReadPartArgsSchema,
  label: (args, s) => `Looking at ${partLabel(findNode(s.draft.design, args.id)?.node, args.id)}`,
  async run(args, s) {
    const hit = findNode(s.draft.design, args.id);
    if (!hit) return textOutput(`Part ${args.id} not found. Use read_design to see the ids.`);
    return textOutput(untrusted(JSON.stringify(capped(hit.node)), 'part'));
  },
};
