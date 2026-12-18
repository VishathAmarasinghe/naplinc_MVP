"use client";

import { useProjectStore } from "@/stores/projectStore";
import { SectionPlanCard } from "./SectionPlanCard";
import { Button } from "@/components/ui/button";

export function PlanReviewPanel() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const recompile = useProjectStore((s) => s.recompile);
  const loading = useProjectStore((s) => s.loading);

  if (!activeProject?.contentPlan) {
    return (
      <p className="text-xs text-muted-foreground">
        No content plan yet. Use the brief form above to generate one.
      </p>
    );
  }

  const plan = activeProject.contentPlan;
  const order =
    activeProject.sectionOrder.length > 0
      ? activeProject.sectionOrder
      : plan.sections.map((s) => s.id);
  const orderedSections = order
    .map((id) => plan.sections.find((s) => s.id === id))
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{plan.title}</h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => recompile()}
        >
          Recompile
        </Button>
      </div>
      {activeProject.compiledLayout?.warnings?.length ? (
        <ul className="text-[10px] text-amber-600 dark:text-amber-400">
          {activeProject.compiledLayout.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex max-h-[320px] flex-col gap-2 overflow-y-auto pr-1">
        {orderedSections.map((section, i) =>
          section ? (
            <SectionPlanCard
              key={section.id}
              section={section}
              index={i}
              enabled={order.includes(section.id)}
            />
          ) : null
        )}
      </div>
    </div>
  );
}
