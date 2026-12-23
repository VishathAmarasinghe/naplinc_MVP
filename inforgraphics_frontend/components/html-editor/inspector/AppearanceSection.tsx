"use client";

import { parsePx } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useInspectorApply } from "@/hooks/useInspectorApply";
import { useInspectorActions } from "@/stores/htmlCanvasSessionStore";
import { InspectorSlider } from "./controls/InspectorSlider";

type AppearanceSectionProps = {
  snapshot: ElementSnapshot;
};

export function AppearanceSection({ snapshot }: AppearanceSectionProps) {
  const { apply, getProp, rangeActive } = useInspectorApply(snapshot);
  const actions = useInspectorActions();
  const uid = snapshot.uid;

  const opacityProp = getProp("opacity");
  const radiusProp = getProp("borderRadius");
  const paddingProp = getProp("padding");

  const applyElement = (css: string, value: string) => {
    actions?.applyProperty(uid, css, value);
  };

  const opacityPercent = Math.round(
    parseFloat(opacityProp?.computed ?? "1") * 100
  );
  const radius = parsePx(radiusProp?.computed ?? "0px");
  const padding = parsePx(paddingProp?.computed ?? "0px");

  return (
    <SidebarSection title="Appearance" defaultOpen>
      {opacityProp ? (
        <InspectorSlider
          id={`element-opacity-${uid}`}
          label="Opacity"
          value={opacityPercent}
          min={0}
          max={100}
          unit="%"
          onChange={(n) => applyElement("opacity", String(n / 100))}
        />
      ) : null}

      {radiusProp ? (
        <InspectorSlider
          id={`radius-${uid}`}
          label="Corner radius"
          value={radius}
          min={0}
          max={999}
          unit="px"
          onChange={(n) =>
            rangeActive
              ? apply("border-radius", `${n}px`)
              : applyElement("border-radius", `${n}px`)
          }
        />
      ) : null}

      {paddingProp ? (
        <InspectorSlider
          id={`padding-${uid}`}
          label="Padding"
          value={padding}
          min={0}
          max={64}
          unit="px"
          onChange={(n) =>
            rangeActive
              ? apply("padding", `${n}px`)
              : applyElement("padding", `${n}px`)
          }
        />
      ) : null}
    </SidebarSection>
  );
}
