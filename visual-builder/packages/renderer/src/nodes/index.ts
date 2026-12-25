import type { ElementNode, Node } from '@vb/schema';
import { renderBlock } from './block.ts';
import { renderElement } from './element.ts';
import { renderIcon } from './icon.ts';
import { renderImage } from './image.ts';
import { renderSpacer } from './spacer.ts';
import type { NodeEnv } from './types.ts';

export type { NodeEnv } from './types.ts';
export { renderList, renderRuns, MARK_CSS } from './runs.ts';
export { blurWarning, computeCrop, pictureRadius, shapeCss, type Crop } from './crop.ts';

/** Renders any node to an HTML string. Children are never the root. */
export function renderNode(node: Node, env: NodeEnv): string {
  const child = (n: Node) => renderNode(n, { ...env, isRoot: false, around: undefined });
  switch (node.type) {
    case 'spacer': return renderSpacer(node);
    case 'image': return renderImage(node, env);
    case 'block': return renderBlock(node, env);
    case 'icon': return renderIcon(node, env);
    default: return renderElement(node as ElementNode, env, child);
  }
}
