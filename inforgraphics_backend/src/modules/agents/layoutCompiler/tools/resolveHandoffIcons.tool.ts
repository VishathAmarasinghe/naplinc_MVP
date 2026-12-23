import { z } from "zod";
import { tool } from "langchain";
import { collectIconsFromHandoff } from "../lib/handoffIcons";
import type { LayoutCompilerDeps } from "../deps";
import type { ResolvedHandoffIcons } from "../types";

export function resolveIconsFromHandoff(
  handoff: LayoutCompilerDeps["runContext"]["handoff"]
): ResolvedHandoffIcons {
  const icons = collectIconsFromHandoff(handoff);
  return {
    prefix: handoff.iconCollectionLock.prefix,
    icons,
    message:
      icons.length > 0
        ? "Use these icon names verbatim. Do not call search_icons unless a name is missing."
        : "No icons in handoff blocks; use search_icons only if needed.",
  };
}

export function executeResolveHandoffIcons(deps: LayoutCompilerDeps): ResolvedHandoffIcons {
  if (deps.runContext.resolvedIcons) {
    return deps.runContext.resolvedIcons;
  }
  const resolved = resolveIconsFromHandoff(deps.runContext.handoff);
  deps.runContext.resolvedIcons = resolved;
  return resolved;
}

export function createResolveHandoffIconsTool(deps: LayoutCompilerDeps) {
  return tool(
    async () => JSON.stringify(executeResolveHandoffIcons(deps)),
    {
      name: "resolve_handoff_icons",
      description:
        "Returns icon prefix+name pairs from the handoff. Usually pre-resolved in the task message — call only if icons are missing.",
      schema: z.object({}),
    }
  );
}
