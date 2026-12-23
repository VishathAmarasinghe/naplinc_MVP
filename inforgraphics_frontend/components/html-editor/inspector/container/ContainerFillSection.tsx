"use client";

import { colorToRgba } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useContainerInspectorApply } from "@/hooks/useContainerInspectorApply";
import { FillRow } from "../controls/FillRow";

type ContainerFillSectionProps = {
  snapshot: ElementSnapshot;
};

export function ContainerFillSection({ snapshot }: ContainerFillSectionProps) {
  const { apply, reset, getProp } = useContainerInspectorApply(snapshot);
  const bgProp = getProp("backgroundColor");

  if (!bgProp) return null;

  return (
    <SidebarSection title="Fill" defaultOpen>
      <FillRow
        label="Background"
        computed={bgProp.computed}
        origin={bgProp.origin}
        onChange={(hex, opacity) =>
          apply("background-color", colorToRgba(hex, opacity))
        }
        onReset={() => reset("background-color")}
      />
    </SidebarSection>
  );
}
