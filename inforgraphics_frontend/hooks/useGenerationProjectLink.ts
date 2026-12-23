"use client";

import { useEffect } from "react";
import { useGenerationSessionStore } from "@/stores/generationSessionStore";
import { useProjectStore } from "@/stores/projectStore";

/** Link active infographic project to chat pipeline persistence (R3). */
export function useGenerationProjectLink() {
  const activeProjectId = useProjectStore((s) => s.activeProject?.id ?? null);
  const setActiveProjectId = useGenerationSessionStore((s) => s.setActiveProjectId);

  useEffect(() => {
    setActiveProjectId(activeProjectId);
  }, [activeProjectId, setActiveProjectId]);
}
