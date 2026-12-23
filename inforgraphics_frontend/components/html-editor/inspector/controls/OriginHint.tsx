"use client";

import type { StyleOrigin } from "@/lib/htmlCanvas/inspector/types";
import { cn } from "@/lib/utils";

type OriginHintProps = {
  origin: StyleOrigin;
  className?: string;
};

const LABELS: Record<StyleOrigin, string> = {
  inline: "Custom",
  inherited: "From design",
  design: "From design",
  default: "Default",
};

export function OriginHint({ origin, className }: OriginHintProps) {
  const isCustom = origin === "inline";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[10px]",
        isCustom ? "text-primary" : "text-muted-foreground",
        className
      )}
      title={LABELS[origin]}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          isCustom ? "bg-primary" : "bg-muted-foreground/40"
        )}
      />
      {LABELS[origin]}
    </span>
  );
}
