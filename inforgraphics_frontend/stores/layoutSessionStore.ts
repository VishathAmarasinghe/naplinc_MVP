"use client";

import { create } from "zustand";
import {
  compileLayoutDocument,
  type CompileOptions,
} from "@/lib/layout/compileDocument";
import { createDefaultLayoutDocument } from "@/lib/layout/defaultLayoutDocument";
import { insertIconIntoLayoutDocument } from "@/lib/layout/insertIcon";
import type { IconDefinition } from "@/types/iconStyles";
import type { CanvasPreset, LayoutDocument, SafeArea } from "@/types/layoutDocument";
import type { RenderDocument } from "@/types/renderDocument";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import {
  applyLayoutDesignSystemFromDocument,
  applyLayoutDesignSystemToStores,
  buildLayoutDesignSystemFromStores,
  getCompileDesignFromDocument,
  patchLayoutDocumentDesignSystem,
} from "@/lib/layout/layoutDesignSystem";

type LayoutSessionState = {
  layoutDocument: LayoutDocument;
  renderDocument: RenderDocument;
  showGrid: boolean;
  showSafeArea: boolean;
  showSectionDebug: boolean;
  canvasZoom: number;
  chatOpen: boolean;

  setShowGrid: (show: boolean) => void;
  setShowSafeArea: (show: boolean) => void;
  setShowSectionDebug: (show: boolean) => void;
  setCanvasZoom: (zoom: number) => void;
  resetCanvasZoom: () => void;
  setChatOpen: (open: boolean) => void;
  setLayoutDocument: (doc: LayoutDocument) => void;
  loadFixture: () => Promise<void>;
  resetDocument: () => void;
  setCanvasPreset: (preset: CanvasPreset) => void;
  setSafeArea: (patch: Partial<SafeArea>) => void;
  setSafeAreaUniform: (value: number) => void;
  setGridGutter: (gutter: number) => void;
  setGridRows: (rows: number) => void;
  recompile: () => void;
  syncDesignSystemToDocument: () => void;
  insertIcon: (icon: IconDefinition) => void;
};

function buildCompileOptions(
  doc: LayoutDocument,
  debugSections: boolean
): CompileOptions {
  const { designTheme, designFonts } = getCompileDesignFromDocument(doc);
  return {
    debugSections,
    designTheme,
    designFonts,
  };
}

function compile(doc: LayoutDocument, debugSections: boolean): RenderDocument {
  return compileLayoutDocument(doc, buildCompileOptions(doc, debugSections));
}

function withSyncedDesignSystem(doc: LayoutDocument): LayoutDocument {
  return patchLayoutDocumentDesignSystem(doc, buildLayoutDesignSystemFromStores());
}

export const useLayoutSessionStore = create<LayoutSessionState>((set, get) => {
  const initialDoc = createDefaultLayoutDocument();
  const initialRender = compile(initialDoc, false);

  return {
    layoutDocument: initialDoc,
    renderDocument: initialRender,
    showGrid: true,
    showSafeArea: true,
    showSectionDebug: false,
    canvasZoom: 1,
    chatOpen: true,

    setShowGrid: (show) => set({ showGrid: show }),
    setShowSafeArea: (show) => set({ showSafeArea: show }),
    setShowSectionDebug: (show) => {
      set({ showSectionDebug: show });
      const doc = get().layoutDocument;
      set({
        renderDocument: compile(doc, show),
      });
    },
    setCanvasZoom: (zoom) =>
      set({ canvasZoom: Math.min(2, Math.max(0.25, zoom)) }),
    resetCanvasZoom: () => set({ canvasZoom: 1 }),
    setChatOpen: (open) => set({ chatOpen: open }),

    setLayoutDocument: (doc) => {
      if (doc.meta.designSystem) {
        applyLayoutDesignSystemToStores(doc.meta.designSystem);
      }
      const synced = doc.meta.designSystem ? doc : withSyncedDesignSystem(doc);
      set({
        layoutDocument: synced,
        renderDocument: compile(synced, get().showSectionDebug),
      });
    },

    loadFixture: async () => {
      const res = await fetch("/fixtures/layout-document.sample.json");
      if (!res.ok) throw new Error("Failed to load fixture");
      const doc = (await res.json()) as LayoutDocument;
      await applyLayoutDesignSystemFromDocument(doc);
      const synced = doc.meta.designSystem ? doc : withSyncedDesignSystem(doc);
      set({
        layoutDocument: synced,
        renderDocument: compile(synced, get().showSectionDebug),
      });
    },

    resetDocument: () => {
      const doc = createDefaultLayoutDocument(
        get().layoutDocument.meta.canvasPreset
      );
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    setCanvasPreset: (preset) => {
      const { widthPx, heightPx } = CANVAS_DISPLAY[preset];
      const doc = {
        ...get().layoutDocument,
        meta: { ...get().layoutDocument.meta, canvasPreset: preset },
        canvas: { ...get().layoutDocument.canvas, widthPx, heightPx },
      };
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    setSafeArea: (patch) => {
      const doc = {
        ...get().layoutDocument,
        canvas: {
          ...get().layoutDocument.canvas,
          safeArea: { ...get().layoutDocument.canvas.safeArea, ...patch },
        },
      };
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    setSafeAreaUniform: (value) => {
      get().setSafeArea({
        top: value,
        right: value,
        bottom: value,
        left: value,
      });
    },

    setGridGutter: (gutter) => {
      const doc = {
        ...get().layoutDocument,
        canvas: {
          ...get().layoutDocument.canvas,
          grid: { ...get().layoutDocument.canvas.grid, gutter },
        },
      };
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    setGridRows: (rows) => {
      const doc = {
        ...get().layoutDocument,
        canvas: {
          ...get().layoutDocument.canvas,
          grid: { ...get().layoutDocument.canvas.grid, rows },
        },
        root: {
          ...get().layoutDocument.root,
          subgrid: {
            columns: get().layoutDocument.root.subgrid?.columns ?? 12,
            rows,
          },
        },
      };
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    recompile: () => {
      const doc = get().layoutDocument;
      set({
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    syncDesignSystemToDocument: () => {
      const doc = withSyncedDesignSystem(get().layoutDocument);
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },

    insertIcon: (icon) => {
      const doc = insertIconIntoLayoutDocument(get().layoutDocument, icon);
      set({
        layoutDocument: doc,
        renderDocument: compile(doc, get().showSectionDebug),
      });
    },
  };
});
