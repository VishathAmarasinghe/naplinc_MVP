"use client";

import { useEffect } from "react";
import { hydrateProjectToHtmlCanvas } from "@/lib/agentsV2/hydrateProjectToHtmlCanvas";
import { useProjectStore } from "@/stores/projectStore";

/** When a project with saved HTML artifacts is selected, apply it to the iframe canvas. */
export function useHtmlProjectHydration() {
  const activeProject = useProjectStore((s) => s.activeProject);

  useEffect(() => {
    if (!activeProject?.composedDocument || !activeProject.postDesign) return;
    void hydrateProjectToHtmlCanvas(activeProject).catch(() => {
      /* hydration optional */
    });
  }, [activeProject?.id, activeProject?.updatedAt]);
}
