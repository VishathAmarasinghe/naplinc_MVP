"use client";

import { parsePx } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useContainerInspectorApply } from "@/hooks/useContainerInspectorApply";
import { InspectorSlider } from "../controls/InspectorSlider";

type ContainerAppearanceSectionProps = {
  snapshot: ElementSnapshot;
};

export function ContainerAppearanceSection({
  snapshot,
}: ContainerAppearanceSectionProps) {
  const { apply, getProp } = useContainerInspectorApply(snapshot);

  const opacityProp = getProp("opacity");
  const radiusProp = getProp("borderRadius");
  const paddingProp = getProp("padding");
  const shadowProp = getProp("boxShadow");

  const opacityPercent = Math.round(
    parseFloat(opacityProp?.computed ?? "1") * 100
  );
  const radius = parsePx(radiusProp?.computed ?? "0px");
  const padding = parsePx(paddingProp?.computed ?? "0px");

  return (
    <SidebarSection title="Appearance" defaultOpen>
      {opacityProp ? (
        <InspectorSlider
          id={`container-opacity-${snapshot.uid}`}
          label="Opacity"
          value={opacityPercent}
          min={0}
          max={100}
          unit="%"
          onChange={(n) => apply("opacity", String(n / 100))}
        />
      ) : null}

      {radiusProp ? (
        <InspectorSlider
          id={`container-radius-${snapshot.uid}`}
          label="Corner radius"
          value={radius}
          min={0}
          max={999}
          unit="px"
          onChange={(n) => apply("border-radius", `${n}px`)}
        />
      ) : null}

      {paddingProp ? (
        <InspectorSlider
          id={`container-padding-${snapshot.uid}`}
          label="Padding"
          value={padding}
          min={0}
          max={120}
          unit="px"
          onChange={(n) => apply("padding", `${n}px`)}
        />
      ) : null}

      {shadowProp && snapshot.flags.hasShadow ? (
        <div className="space-y-1">
          <p className="text-[10px] font-medium text-muted-foreground">Shadow</p>
          <p className="truncate rounded-md border border-border bg-muted/30 px-2 py-1.5 text-[10px] text-muted-foreground">
            {shadowProp.computed || "none"}
          </p>
        </div>
      ) : null}
    </SidebarSection>
  );
}
