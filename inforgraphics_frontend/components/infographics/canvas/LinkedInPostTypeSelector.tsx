"use client";

import { LINKEDIN_POST_TYPES } from "@/lib/constants/canvas";
import type { CanvasPreset } from "@/types/infographic";
import { cn } from "@/lib/utils";

type LinkedInPostTypeSelectorProps = {
  value: CanvasPreset;
  onChange: (preset: CanvasPreset) => void;
  disabled?: boolean;
};

export function LinkedInPostTypeSelector({
  value,
  onChange,
  disabled,
}: LinkedInPostTypeSelectorProps) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">
        LinkedIn post type
      </span>
      <div className="flex flex-col gap-2">
        {LINKEDIN_POST_TYPES.map((postType) => {
          const selected = value === postType.preset;
          return (
            <button
              key={postType.preset}
              type="button"
              disabled={disabled}
              onClick={() => onChange(postType.preset)}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                "hover:bg-sidebar-accent/80",
                selected
                  ? "border-sidebar-primary bg-sidebar-accent ring-1 ring-sidebar-primary/30"
                  : "border-sidebar-border bg-sidebar-accent/30",
                disabled && "pointer-events-none opacity-50"
              )}
            >
              <div
                className={cn(
                  "mt-0.5 shrink-0 rounded-sm border-2 border-muted-foreground/40 bg-muted",
                  postType.preset === "linkedin_1_1"
                    ? "h-10 w-10"
                    : "h-10 w-8"
                )}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-tight">{postType.label}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {postType.description}
                </p>
                <p className="mt-1 text-[10px] font-mono text-muted-foreground/80">
                  {postType.dimensions}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
