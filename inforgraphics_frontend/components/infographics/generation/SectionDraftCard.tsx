"use client";

import { memo } from "react";
import type { PartialSection } from "@/types/agentsV2Events";
import { cn } from "@/lib/utils";

type SectionDraftCardProps = {
  section: PartialSection;
  className?: string;
};

function blockLabel(block: Record<string, unknown>): string {
  const kind = typeof block.kind === "string" ? block.kind : "block";
  const role = typeof block.role === "string" ? block.role : undefined;
  return role ? `${kind} (${role})` : kind;
}

function blockSnippet(block: Record<string, unknown>): string | null {
  if (typeof block.content === "string" && block.content.trim()) {
    return block.content.trim().slice(0, 80);
  }
  if (typeof block.text === "string" && block.text.trim()) {
    return block.text.trim().slice(0, 80);
  }
  return null;
}

export const SectionDraftCard = memo(function SectionDraftCard({
  section,
  className,
}: SectionDraftCardProps) {
  const blocks = section.blocks ?? [];

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-muted/30 p-3 text-sm",
        className
      )}
    >
      <p className="font-medium text-foreground">{section.id}</p>
      {section.purpose && (
        <p className="mt-1 text-muted-foreground text-xs">{section.purpose}</p>
      )}
      {section.narrativeRole && (
        <span className="mt-2 inline-block rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
          {section.narrativeRole}
        </span>
      )}
      {blocks.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {blocks.map((block, index) => {
            const snippet = blockSnippet(block);
            return (
              <li key={`${section.id}-block-${index}`} className="text-xs">
                <span className="font-medium text-foreground">
                  {blockLabel(block)}
                </span>
                {snippet && (
                  <span className="text-muted-foreground"> — {snippet}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});
