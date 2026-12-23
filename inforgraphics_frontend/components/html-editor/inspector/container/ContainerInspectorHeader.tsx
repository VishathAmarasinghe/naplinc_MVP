"use client";

import { Box, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInspectorActions } from "@/stores/htmlCanvasSessionStore";

type ContainerInspectorHeaderProps = {
  label: string;
  tagName: string;
  onDrillText?: () => void;
};

export function ContainerInspectorHeader({
  label,
  tagName,
  onDrillText,
}: ContainerInspectorHeaderProps) {
  const actions = useInspectorActions();

  return (
    <div className="border-b border-sidebar-border px-4 py-3">
      <div className="flex items-start gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Box className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold capitalize text-foreground">Container</p>
          <p className="text-[10px] text-muted-foreground" title={label || tagName}>
            {label || tagName}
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

      <div className="mt-2 flex flex-wrap gap-1.5">
        {onDrillText ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 text-[10px]"
            onClick={onDrillText}
          >
            Edit text
          </Button>
        ) : null}
      </div>

      <p className="mt-2 text-[10px] text-muted-foreground">
        Double-click text inside this block to edit typography.
      </p>
    </div>
  );
}
