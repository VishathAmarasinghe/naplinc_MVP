"use client";

import { colorToRgba } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useInspectorApply } from "@/hooks/useInspectorApply";
import { useInspectorActions } from "@/stores/htmlCanvasSessionStore";
import { FillRow } from "./controls/FillRow";

type FillSectionProps = {
  snapshot: ElementSnapshot;
};

export function FillSection({ snapshot }: FillSectionProps) {
  const actions = useInspectorActions();
  const { apply, reset, applyHighlight, resetHighlight, getProp, rangeActive } =
    useInspectorApply(snapshot);
  const uid = snapshot.uid;

  const colorProp = getProp("color");
  const highlightProp = getProp("highlightColor");
  const bgProp = getProp("backgroundColor");

  const applyColor = (css: string, hex: string, opacity: number) => {
    apply(css, colorToRgba(hex, opacity));
  };

  return (
    <SidebarSection title="Fill" defaultOpen>
      {colorProp ? (
        <FillRow
          label="Text color"
          computed={colorProp.computed}
          origin={colorProp.origin}
          onChange={(hex, opacity) => applyColor("color", hex, opacity)}
          onReset={() => reset("color")}
        />
      ) : null}

      {highlightProp ? (
        <FillRow
          label="Highlight"
          computed={highlightProp.computed}
          origin={highlightProp.origin}
          pickerFallbackHex="#FFEB3B"
          minApplyOpacity={100}
          onChange={(hex, opacity) =>
            applyHighlight(colorToRgba(hex, opacity))
          }
          onReset={() => resetHighlight()}
        />
      ) : null}

      {bgProp ? (
        <FillRow
          label="Background"
          computed={bgProp.computed}
          origin={bgProp.origin}
          onChange={(hex, opacity) =>
            actions?.applyProperty(uid, "background-color", colorToRgba(hex, opacity))
          }
          onReset={() => actions?.resetProperty(uid, "background-color")}
        />
      ) : null}

      {rangeActive ? (
        <p className="text-[10px] text-muted-foreground">
          Text color and highlight apply to the selection. Background applies to the whole block.
        </p>
      ) : null}
    </SidebarSection>
  );
}
