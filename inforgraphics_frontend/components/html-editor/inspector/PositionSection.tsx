"use client";

import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";

type PositionSectionProps = {
  snapshot: ElementSnapshot;
};

export function PositionSection({ snapshot }: PositionSectionProps) {
  const { x, y, width, height } = snapshot.rect;

  return (
    <SidebarSection title="Position" defaultOpen>
      <div className="grid grid-cols-2 gap-2">
        <ReadOnlyField label="X" value={x} />
        <ReadOnlyField label="Y" value={y} />
        <ReadOnlyField label="W" value={width} />
        <ReadOnlyField label="H" value={height} />
      </div>
    </SidebarSection>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border bg-muted/30 px-2 py-1.5">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="text-xs tabular-nums text-foreground">{value}</p>
    </div>
  );
}
