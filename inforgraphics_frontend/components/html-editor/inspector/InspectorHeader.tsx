"use client";

import { Type, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { truncateLabel } from "@/lib/htmlCanvas/inspector/truncateLabel";
import { useInspectorActions } from "@/stores/htmlCanvasSessionStore";

type InspectorHeaderProps = {
  label: string;
  tagName: string;
  rangeActive?: boolean;
  rangePreview?: string;
};

export function InspectorHeader({
  label,
  tagName,
  rangeActive,
  rangePreview,
}: InspectorHeaderProps) {
  const actions = useInspectorActions();
  const displayLabel = truncateLabel(label || tagName, 15);

  return (
    <div className="border-b border-sidebar-border px-4 py-3">
      <div className="flex items-start gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Type className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold capitalize text-foreground">Text</p>
          <p className="text-[10px] text-muted-foreground" title={label || tagName}>
            {displayLabel}
          </p>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7 shrink-0"
          onClick={() => actions?.clearSelection()}
          aria-label="Deselect"
        >
          <X className="size-4" />
        </Button>
      </div>

      {rangeActive && rangePreview ? (
        <p className="mt-2 rounded-md bg-primary/5 px-2 py-1 text-[10px] text-primary">
          Selection: &ldquo;{rangePreview}&rdquo;
        </p>
      ) : (
        <p className="mt-2 text-[10px] text-muted-foreground">
          Double-click text, then highlight words to style a selection.
        </p>
      )}
    </div>
  );
}
