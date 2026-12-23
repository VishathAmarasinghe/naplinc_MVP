"use client";

import {
  ALIGN_ITEMS_OPTIONS,
  DISPLAY_OPTIONS,
  FLEX_DIRECTION_OPTIONS,
  JUSTIFY_CONTENT_OPTIONS,
  OVERFLOW_OPTIONS,
} from "@/lib/htmlCanvas/inspector/propertyCatalog";
import { parseBoxSidesMax, parsePx } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useContainerInspectorApply } from "@/hooks/useContainerInspectorApply";
import { InspectorSelect } from "../controls/InspectorSelect";
import { InspectorSlider } from "../controls/InspectorSlider";

type ContainerLayoutSectionProps = {
  snapshot: ElementSnapshot;
};

export function ContainerLayoutSection({ snapshot }: ContainerLayoutSectionProps) {
  const { apply, getProp } = useContainerInspectorApply(snapshot);

  const display = (getProp("display")?.computed ?? "block").trim();
  const gap = parsePx(getProp("gap")?.computed ?? "0px");
  const flexDirection = getProp("flexDirection")?.computed ?? "row";
  const alignItems = getProp("alignItems")?.computed ?? "stretch";
  const justifyContent = getProp("justifyContent")?.computed ?? "flex-start";
  const overflow = getProp("overflow")?.computed ?? "visible";
  const margin = parseBoxSidesMax(getProp("margin")?.computed ?? "0px");

  const isFlexOrGrid = display.includes("flex") || display === "grid";

  return (
    <>
      <SidebarSection title="Layout" defaultOpen>
        <InspectorSelect
          label="Display"
          value={display}
          options={DISPLAY_OPTIONS.map((v) => ({ value: v, label: v }))}
          onChange={(v) => apply("display", v)}
        />

        {isFlexOrGrid ? (
          <InspectorSlider
            id={`container-gap-${snapshot.uid}`}
            label="Gap"
            value={gap}
            min={0}
            max={80}
            unit="px"
            onChange={(n) => apply("gap", `${n}px`)}
          />
        ) : null}

        {display.includes("flex") ? (
          <>
            <InspectorSelect
              label="Direction"
              value={flexDirection}
              options={FLEX_DIRECTION_OPTIONS.map((v) => ({
                value: v,
                label: v,
              }))}
              onChange={(v) => apply("flex-direction", v)}
            />
            <InspectorSelect
              label="Align"
              value={alignItems}
              options={ALIGN_ITEMS_OPTIONS.map((v) => ({ value: v, label: v }))}
              onChange={(v) => apply("align-items", v)}
            />
            <InspectorSelect
              label="Justify"
              value={justifyContent}
              options={JUSTIFY_CONTENT_OPTIONS.map((v) => ({
                value: v,
                label: v,
              }))}
              onChange={(v) => apply("justify-content", v)}
            />
          </>
        ) : null}

        <InspectorSelect
          label="Overflow"
          value={overflow}
          options={OVERFLOW_OPTIONS.map((v) => ({ value: v, label: v }))}
          onChange={(v) => apply("overflow", v)}
        />
      </SidebarSection>

      <SidebarSection title="Advanced" defaultOpen={false}>
        <InspectorSlider
          id={`container-margin-${snapshot.uid}`}
          label="Margin"
          value={margin}
          min={0}
          max={120}
          unit="px"
          onChange={(n) => apply("margin", `${n}px`)}
        />
      </SidebarSection>
    </>
  );
}
