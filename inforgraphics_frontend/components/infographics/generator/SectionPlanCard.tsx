"use client";

import type { ContentSection } from "@/types/infographic";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useProjectStore } from "@/stores/projectStore";

type SectionPlanCardProps = {
  section: ContentSection;
  index: number;
  enabled: boolean;
};

export function SectionPlanCard({ section, index, enabled }: SectionPlanCardProps) {
  const moveSection = useProjectStore((s) => s.moveSection);
  const toggleSection = useProjectStore((s) => s.toggleSection);
  const updateBlockText = useProjectStore((s) => s.updateBlockText);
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
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">#{index + 1}</span>
          <Badge variant="secondary" className="text-xs capitalize">
            {section.type.replace("_", " ")}
          </Badge>
        </div>
        <div className="flex gap-0.5">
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
      {enabled &&
        section.blocks.map((block) => (
          <div key={block.id} className="mb-2 last:mb-0">
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {block.kind.replace(/_/g, " ")}
            </label>
            <Input
              value={block.text}
              disabled={loading}
              onChange={(e) =>
                updateBlockText(section.id, block.id, e.target.value)
              }
              className="mt-0.5 h-8 text-xs"
            />
          </div>
        ))}
    </div>
  );
}
