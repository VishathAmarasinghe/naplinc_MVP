import {
  applyLayoutDesignSystemToStores,
  resolveLayoutDesignSystem,
} from "@/lib/layout/layoutDesignSystem";
import type { AgentsV2StreamEvent, DesignPicks } from "@/types/agentsV2Events";
import type { LayoutDesignSystem } from "@/types/layoutDocument";

function partialFromPicks(
  designPicks: DesignPicks,
  patch: Partial<LayoutDesignSystem>
): LayoutDesignSystem {
  return {
    colorPresetId: patch.colorPresetId ?? designPicks.colorPresetId ?? "custom",
    colorPresetName: patch.colorPresetName ?? designPicks.colorPresetName,
    fontComboId: patch.fontComboId ?? designPicks.fontComboId ?? "custom",
    fontComboLabel: patch.fontComboLabel ?? designPicks.fontComboLabel,
  } as LayoutDesignSystem;
}

/** Sync palette/font SSE picks to HTML editor theme stores (no layout grid document). */
export async function syncDesignFromEventForHtml(
  event: AgentsV2StreamEvent,
  designPicks: DesignPicks
): Promise<void> {
  if (event.type === "design.palette_selected") {
    const partial = partialFromPicks(designPicks, {
      colorPresetId: event.colorPresetId,
      colorPresetName: event.colorPresetName,
    });
    const resolved = await resolveLayoutDesignSystem(partial);
    if (resolved) applyLayoutDesignSystemToStores(resolved);
    return;
  }

  if (event.type === "design.font_selected") {
    const partial = partialFromPicks(designPicks, {
      fontComboId: event.fontComboId,
      fontComboLabel: event.fontComboLabel,
    });
    const resolved = await resolveLayoutDesignSystem(partial);
    if (resolved) applyLayoutDesignSystemToStores(resolved);
  }
}
