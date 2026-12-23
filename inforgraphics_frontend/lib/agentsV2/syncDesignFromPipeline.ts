import { DEFAULT_DESIGN_TOKENS } from "@/lib/theme/designColors";
import {
  applyLayoutDesignSystemFromDocument,
  applyLayoutDesignSystemToStores,
  patchLayoutDocumentDesignSystem,
} from "@/lib/layout/layoutDesignSystem";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";
import type {
  AgentsV2StreamEvent,
  DesignPicks,
  SemanticLayoutSpec,
} from "@/types/agentsV2Events";
import type { LayoutDesignSystem } from "@/types/layoutDocument";

function defaultDesignSystem(
  designPicks: DesignPicks,
  partial?: Partial<LayoutDesignSystem>
): LayoutDesignSystem {
  const doc = useLayoutSessionStore.getState().layoutDocument;
  const existing = doc.meta.designSystem;

  return {
    colorPresetId:
      partial?.colorPresetId ??
      designPicks.colorPresetId ??
      existing?.colorPresetId ??
      "custom",
    colorPresetName:
      partial?.colorPresetName ??
      designPicks.colorPresetName ??
      existing?.colorPresetName,
    fontComboId:
      partial?.fontComboId ??
      designPicks.fontComboId ??
      existing?.fontComboId ??
      "custom",
    fontComboLabel:
      partial?.fontComboLabel ??
      designPicks.fontComboLabel ??
      existing?.fontComboLabel,
    colors: existing?.colors ?? DEFAULT_DESIGN_TOKENS,
    fonts: existing?.fonts ?? {
      headingFontFamily: "Inter",
      headingFontWeight: "700",
      bodyFontFamily: "Inter",
      bodyFontWeight: "400",
    },
  };
}

export async function syncDesignFromEvent(
  event: AgentsV2StreamEvent,
  designPicks: DesignPicks
): Promise<void> {
  if (event.type === "design.palette_selected") {
    const partial = defaultDesignSystem(designPicks, {
      colorPresetId: event.colorPresetId,
      colorPresetName: event.colorPresetName,
    });
    applyLayoutDesignSystemToStores(partial);
    const doc = patchLayoutDocumentDesignSystem(
      useLayoutSessionStore.getState().layoutDocument,
      partial
    );
    useLayoutSessionStore.getState().setLayoutDocument(doc);
    return;
  }

  if (event.type === "design.font_selected") {
    const partial = defaultDesignSystem(designPicks, {
      fontComboId: event.fontComboId,
      fontComboLabel: event.fontComboLabel,
    });
    applyLayoutDesignSystemToStores(partial);
    const doc = patchLayoutDocumentDesignSystem(
      useLayoutSessionStore.getState().layoutDocument,
      partial
    );
    useLayoutSessionStore.getState().setLayoutDocument(doc);
  }
}

export async function syncDesignFromSpec(spec: SemanticLayoutSpec): Promise<void> {
  const intent = spec.designIntent;
  if (!intent?.colorPresetId && !intent?.fontComboId) return;

  const partial = defaultDesignSystem({}, {
    colorPresetId: intent.colorPresetId,
    fontComboId: intent.fontComboId,
  });

  const patched = patchLayoutDocumentDesignSystem(
    useLayoutSessionStore.getState().layoutDocument,
    partial
  );
  await applyLayoutDesignSystemFromDocument(patched);
  useLayoutSessionStore.getState().setLayoutDocument(patched);
}
