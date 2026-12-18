import type { ElementNode, Node } from '@vb/schema';
import { renderElement } from './element.ts';
import { renderSpacer } from './spacer.ts';
import type { NodeEnv } from './types.ts';

export type { NodeEnv } from './types.ts';
export { renderRuns } from './runs.ts';

/** Renders any node to an HTML string. Children are never the root. */
export function renderNode(node: Node, env: NodeEnv): string {
  const child = (n: Node) => renderNode(n, { ...env, isRoot: false });
  switch (node.type) {
    case 'spacer': return renderSpacer(node);
    case 'image':
    case 'icon':
    case 'block':
      return `<!-- ${node.type} -->`;
    default: return renderElement(node as ElementNode, env, child);
  }
}
