import type { StrategistHandoff } from "../../contentStrategist/types";

export type HandoffIconRef = {
  blockId: string;
  prefix: string;
  name: string;
};

/**
 * Icons are defined on the handoff — no icon-server search required for compile.
 */
export function collectIconsFromHandoff(handoff: StrategistHandoff): HandoffIconRef[] {
  const lockPrefix = handoff.iconCollectionLock.prefix;
  const refs: HandoffIconRef[] = [];

  const walkBlocks = (blocks: unknown[]) => {
    for (const block of blocks) {
      const b = block as {
        blockId?: string;
        iconSemantic?: { prefix?: string; name?: string };
      };
      if (b.iconSemantic?.name) {
        refs.push({
          blockId: b.blockId ?? "unknown",
          prefix: b.iconSemantic.prefix ?? lockPrefix,
          name: b.iconSemantic.name,
        });
      }
    }
  };

  for (const section of handoff.sections) {
    walkBlocks(section.blocks);
    for (const nested of section.nestedSections ?? []) {
      walkBlocks(nested.blocks);
    }
  }

  return refs;
}

export function iconNameForBlock(
  handoff: StrategistHandoff,
  blockId: string,
  fallback = "verified"
): string {
  const ref = collectIconsFromHandoff(handoff).find((r) => r.blockId === blockId);
  return ref?.name ?? fallback;
}
