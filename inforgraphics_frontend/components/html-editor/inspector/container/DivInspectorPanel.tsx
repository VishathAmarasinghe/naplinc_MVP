"use client";

import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { PositionSection } from "../PositionSection";
import { ContainerInspectorHeader } from "./ContainerInspectorHeader";
import { ContainerFillSection } from "./ContainerFillSection";
import { ContainerStrokeSection } from "./ContainerStrokeSection";
import { ContainerAppearanceSection } from "./ContainerAppearanceSection";
import { ContainerLayoutSection } from "./ContainerLayoutSection";
import { useContainerInspectorApply } from "@/hooks/useContainerInspectorApply";

type DivInspectorPanelProps = {
  snapshot: ElementSnapshot;
};

export function DivInspectorPanel({ snapshot }: DivInspectorPanelProps) {
  const { drillText } = useContainerInspectorApply(snapshot);

  return (
    <>
      <ContainerInspectorHeader
        label={snapshot.label}
        tagName={snapshot.tagName}
        onDrillText={drillText}
      />
      <div className="px-4 pt-1">
        <PositionSection snapshot={snapshot} />
        <ContainerFillSection snapshot={snapshot} />
        <ContainerStrokeSection snapshot={snapshot} />
        <ContainerAppearanceSection snapshot={snapshot} />
        <ContainerLayoutSection snapshot={snapshot} />
      </div>
    </>
  );
}
