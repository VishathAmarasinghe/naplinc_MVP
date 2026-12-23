"use client";

import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { InspectorHeader } from "./InspectorHeader";
import { PositionSection } from "./PositionSection";
import { TypographySection } from "./TypographySection";
import { FillSection } from "./FillSection";
import { StrokeSection } from "./StrokeSection";
import { AppearanceSection } from "./AppearanceSection";
import { AdvancedSection } from "./AdvancedSection";
import { useInspectorApply } from "@/hooks/useInspectorApply";

type TextInspectorPanelProps = {
  snapshot: ElementSnapshot;
};

export function TextInspectorPanel({ snapshot }: TextInspectorPanelProps) {
  const { rangeActive, rangePreview } = useInspectorApply(snapshot);

  return (
    <>
      <InspectorHeader
        label={snapshot.label}
        tagName={snapshot.tagName}
        rangeActive={rangeActive}
        rangePreview={rangePreview}
      />
      <div className="px-4 pt-1">
        <PositionSection snapshot={snapshot} />
        <TypographySection snapshot={snapshot} />
        <FillSection snapshot={snapshot} />
        <StrokeSection snapshot={snapshot} />
        <AppearanceSection snapshot={snapshot} />
        <AdvancedSection snapshot={snapshot} />
      </div>
    </>
  );
}
