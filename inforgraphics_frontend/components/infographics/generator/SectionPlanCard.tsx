"use client";

import type { ContentPlanSection } from "@/types/infographic";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useProjectStore } from "@/stores/projectStore";

type SectionPlanCardProps = {
  section: ContentPlanSection;
  index: number;
  enabled: boolean;
};

function contentPreview(content: Record<string, unknown>): string {
  if (typeof content.title === "string") return content.title;
  if (typeof content.body === "string") return content.body;
  if (Array.isArray(content.items) && content.items.length > 0) {
    const first = content.items[0] as Record<string, unknown>;
    if (typeof first.title === "string") return first.title;
  }
  return JSON.stringify(content).slice(0, 120);
}

export function SectionPlanCard({ section, index, enabled }: SectionPlanCardProps) {
  const moveSection = useProjectStore((s) => s.moveSection);
  const toggleSection = useProjectStore((s) => s.toggleSection);
  const loading = useProjectStore((s) => s.loading);

  return (
    <div
      className={`rounded-lg border p-3 ${
        enabled
          ? "border-sidebar-border bg-sidebar-accent/40"
          : "border-dashed border-sidebar-border opacity-50 bg-sidebar-accent/20"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">#{index + 1}</span>
            <Badge variant="secondary" className="text-xs capitalize">
              {section.band}
            </Badge>
            {section.templateHints?.registry ? (
              <Badge variant="outline" className="text-[10px]">
                {section.templateHints.registry}
              </Badge>
            ) : null}
          </div>
          <p className="truncate text-xs font-medium">{section.purpose}</p>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={loading}
            onClick={() => moveSection(section.id, "up")}
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={loading}
            onClick={() => moveSection(section.id, "down")}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={loading}
            onClick={() => toggleSection(section.id, !enabled)}
          >
            {enabled ? "Hide" : "Show"}
          </Button>
        </div>
      </div>
      {enabled ? (
        <div className="space-y-2 text-xs">
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">Layout: </span>
            {section.layoutIntent}
          </p>
          <p className="line-clamp-2 text-muted-foreground">
            {contentPreview(section.content)}
          </p>
        </div>
      ) : null}
    </div>
  );
}
