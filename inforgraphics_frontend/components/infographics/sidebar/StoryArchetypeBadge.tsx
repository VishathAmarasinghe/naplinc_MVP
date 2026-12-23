"use client";

import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

const ARCHETYPE_LABELS: Record<string, string> = {
  announcement_stats: "Announcement + KPIs",
  feature_list: "Feature highlights",
  syllabus_breakdown: "Syllabus list",
  comparison_split: "Comparison",
};

export function StoryArchetypeBadge() {
  const archetypeId = useLayoutSessionStore(
    (s) => s.layoutDocument.meta.storyArchetypeId
  );
  const label =
    useLayoutSessionStore((s) => s.layoutDocument.meta.storyArchetypeLabel) ??
    (archetypeId ? ARCHETYPE_LABELS[archetypeId] : null);

  if (!archetypeId && !label) return null;

  return (
    <div className="rounded-md border border-border bg-muted/40 px-2.5 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        Story pattern
      </p>
      <p className="text-xs font-medium text-foreground">
        {label ?? archetypeId}
      </p>
    </div>
  );
}
