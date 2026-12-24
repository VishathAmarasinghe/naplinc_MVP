'use client';

import { ContextMenu as ContextMenuPrimitive } from '@base-ui/react/context-menu';

/** The parts of the dropdown menu work inside it; only where it opens is different. */
function ContextMenu({ ...props }: ContextMenuPrimitive.Root.Props) {
  return <ContextMenuPrimitive.Root data-slot="context-menu" {...props} />;
}

function ContextMenuTrigger({ ...props }: ContextMenuPrimitive.Trigger.Props) {
  return <ContextMenuPrimitive.Trigger data-slot="context-menu-trigger" {...props} />;
}

export { ContextMenu, ContextMenuTrigger };
