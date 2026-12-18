"use client";

import { create } from "zustand";
import { infographicApi } from "@/lib/api/client";
import type {
  CanvasPreset,
  ContentPlan,
  CompiledLayout,
  InfographicProject,
} from "@/types/infographic";

type ProjectState = {
  projects: InfographicProject[];
  activeProject: InfographicProject | null;
  loading: boolean;
  error: string | null;
  showGrid: boolean;
  chatOpen: boolean;
  canvasZoom: number;

  setShowGrid: (show: boolean) => void;
  setChatOpen: (open: boolean) => void;
  setCanvasZoom: (zoom: number) => void;
  resetCanvasZoom: () => void;
  loadProjects: () => Promise<void>;
  createProject: (title: string, preset: CanvasPreset) => Promise<void>;
  selectProject: (id: string) => Promise<void>;
  updateContentPlan: (plan: ContentPlan, sectionOrder: string[]) => Promise<void>;
  generatePlan: (brief: {
    topic: string;
    audience?: string;
    tone?: string;
    bullets?: string[];
  }) => Promise<void>;
  recompile: () => Promise<void>;
  setCanvasPreset: (preset: CanvasPreset) => Promise<void>;
  toggleSection: (sectionId: string, enabled: boolean) => Promise<void>;
  moveSection: (sectionId: string, direction: "up" | "down") => Promise<void>;
  updateBlockText: (sectionId: string, blockId: string, text: string) => Promise<void>;
};

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeProject: null,
  loading: false,
  error: null,
  showGrid: true,
  chatOpen: true,
  canvasZoom: 1,

  setShowGrid: (show) => set({ showGrid: show }),
  setChatOpen: (open) => set({ chatOpen: open }),
  setCanvasZoom: (zoom) =>
    set({ canvasZoom: Math.min(2, Math.max(0.25, zoom)) }),
  resetCanvasZoom: () => set({ canvasZoom: 1 }),

  loadProjects: async () => {
    set({ loading: true, error: null });
    try {
      const { projects } = await infographicApi.listProjects();
      set({ projects, loading: false });
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to load projects",
        loading: false,
      });
    }
  },

  createProject: async (title, preset) => {
    set({ loading: true, error: null });
    try {
      const { project } = await infographicApi.createProject({
        title,
        canvasPreset: preset,
      });
      set((s) => ({
        projects: [project, ...s.projects],
        activeProject: project,
        loading: false,
      }));
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to create project",
        loading: false,
      });
    }
  },

  selectProject: async (id) => {
    set({ loading: true, error: null });
    try {
      const { project } = await infographicApi.getProject(id);
      set({ activeProject: project, loading: false });
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to load project",
        loading: false,
      });
    }
  },

  updateContentPlan: async (plan, sectionOrder) => {
    const { activeProject } = get();
    if (!activeProject) return;
    set({ loading: true, error: null });
    try {
      const { compiledLayout } = await infographicApi.compile({
        contentPlan: plan,
        sectionOrder,
        canvasPreset: activeProject.canvasPreset,
      });
      const { project } = await infographicApi.updateProject(activeProject.id, {
        contentPlan: plan,
        sectionOrder,
        title: plan.title,
      });
      set({
        activeProject: { ...project, compiledLayout },
        loading: false,
      });
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to update plan",
        loading: false,
      });
    }
  },

  generatePlan: async (brief) => {
    const { activeProject } = get();
    if (!activeProject) return;
    set({ loading: true, error: null });
    try {
      const { project } = await infographicApi.generatePlan(activeProject.id, brief);
      set((s) => ({
        activeProject: project,
        projects: s.projects.map((p) => (p.id === project.id ? project : p)),
        loading: false,
      }));
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to generate plan",
        loading: false,
      });
    }
  },

  recompile: async () => {
    const { activeProject } = get();
    if (!activeProject) return;
    set({ loading: true, error: null });
    try {
      const { project } = await infographicApi.recompile(activeProject.id);
      set((s) => ({
        activeProject: project,
        projects: s.projects.map((p) => (p.id === project.id ? project : p)),
        loading: false,
      }));
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to recompile",
        loading: false,
      });
    }
  },

  setCanvasPreset: async (preset) => {
    const { activeProject, recompile } = get();
    if (!activeProject) return;
    set({ loading: true, error: null });
    try {
      const { project } = await infographicApi.updateProject(activeProject.id, {
        canvasPreset: preset,
      });
      set({ activeProject: project, loading: false });
      if (project.contentPlan) await recompile();
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to update canvas",
        loading: false,
      });
    }
  },

  toggleSection: async (sectionId, enabled) => {
    const { activeProject, updateContentPlan } = get();
    if (!activeProject?.contentPlan) return;
    const order = activeProject.sectionOrder.length
      ? [...activeProject.sectionOrder]
      : activeProject.contentPlan.sections.map((s) => s.id);
    const nextOrder = enabled
      ? order.includes(sectionId)
        ? order
        : [...order, sectionId]
      : order.filter((id) => id !== sectionId);
    await updateContentPlan(activeProject.contentPlan, nextOrder);
  },

  moveSection: async (sectionId, direction) => {
    const { activeProject, updateContentPlan } = get();
    if (!activeProject?.contentPlan) return;
    const order = activeProject.sectionOrder.length
      ? [...activeProject.sectionOrder]
      : activeProject.contentPlan.sections.map((s) => s.id);
    const idx = order.indexOf(sectionId);
    if (idx === -1) return;
    const swap = direction === "up" ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= order.length) return;
    [order[idx], order[swap]] = [order[swap]!, order[idx]!];
    await updateContentPlan(activeProject.contentPlan, order);
  },

  updateBlockText: async (sectionId, blockId, text) => {
    const { activeProject, updateContentPlan } = get();
    if (!activeProject?.contentPlan) return;
    const plan = {
      ...activeProject.contentPlan,
      sections: activeProject.contentPlan.sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              blocks: section.blocks.map((b) =>
                b.id === blockId ? { ...b, text } : b
              ),
            }
          : section
      ),
    };
    const order =
      activeProject.sectionOrder.length > 0
        ? activeProject.sectionOrder
        : plan.sections.map((s) => s.id);
    await updateContentPlan(plan, order);
  },
}));
