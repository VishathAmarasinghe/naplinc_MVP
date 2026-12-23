"use client";

import {
  BORDER_STYLE_OPTIONS,
} from "@/lib/htmlCanvas/inspector/propertyCatalog";
import { colorToRgba, parsePx } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useContainerInspectorApply } from "@/hooks/useContainerInspectorApply";
import { FillRow } from "../controls/FillRow";
import { InspectorSelect } from "../controls/InspectorSelect";
import { InspectorSlider } from "../controls/InspectorSlider";

type ContainerStrokeSectionProps = {
  snapshot: ElementSnapshot;
};

export function ContainerStrokeSection({ snapshot }: ContainerStrokeSectionProps) {
  const { apply, reset, getProp } = useContainerInspectorApply(snapshot);
  const borderW = getProp("borderWidth");
  const borderStyle = getProp("borderStyle");
  const borderColor = getProp("borderColor");

  if (!borderW || !borderStyle || !borderColor) return null;

  const width = parsePx(borderW.computed);

  return (
    <SidebarSection title="Stroke" defaultOpen>
      <InspectorSlider
        id={`border-width-${snapshot.uid}`}
        label="Width"
        value={width}
        min={0}
        max={20}
        unit="px"
        onChange={(n) => {
          apply("border-width", `${n}px`);
          if (n > 0) apply("border-style", "solid");
        }}
      />

      <InspectorSelect
        label="Style"
        value={borderStyle.computed.trim() || "none"}
        options={BORDER_STYLE_OPTIONS.map((v) => ({ value: v, label: v }))}
        onChange={(v) => apply("border-style", v)}
      />

      <FillRow
        label="Color"
        computed={borderColor.computed}
        origin={borderColor.origin}
        onChange={(hex, opacity) =>
          apply("border-color", colorToRgba(hex, opacity))
        }
        onReset={() => {
          reset("border-color");
          reset("border-width");
          reset("border-style");
        }}
      />
    </SidebarSection>
  );
}
