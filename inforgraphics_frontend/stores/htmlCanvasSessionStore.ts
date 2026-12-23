"use client";

import { create } from "zustand";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import { buildIframeSrcdoc } from "@/lib/htmlCanvas/buildIframeSrcdoc";
import {
  buildExportedHtmlFile,
  downloadHtmlFile,
} from "@/lib/htmlCanvas/exportComposedDocument";
import type {
  ElementSnapshot,
  InspectorBridgeActions,
} from "@/lib/htmlCanvas/inspector/types";
import { loadHtmlDesignFixture } from "@/lib/htmlCanvas/loadHtmlFixture";
import { extractLegacyBodyHtml } from "@/lib/templates/headers/artboardDocument";
import { composeHeaderDocument } from "@/lib/templates/headers/composeHeaderDocument";
import type { HeaderSlotPayload } from "@/lib/templates/headers/types";
import type { CanvasPreset } from "@/types/infographic";

type ApplyHeaderOptions = {
  slots?: HeaderSlotPayload;
  preserveBody?: boolean;
};

type HtmlCanvasSessionState = {
  html: string;
  css: string;
  preset: CanvasPreset;
  editMode: boolean;
  canvasZoom: number;
  chatOpen: boolean;
  title: string;
  designOverrideCss: string;
  fontLinkHref: string;
  loaded: boolean;
  selection: ElementSnapshot | null;
  bridgeActions: InspectorBridgeActions | null;

  headerTemplateId: string | null;
  footerTemplateId: string | null;
  headerSlots: HeaderSlotPayload;
  bodyHtml: string;
  bodyCss: string;
  templateCss: string;
  headerBusy: boolean;
  headerError: string | null;

  setHtmlCss: (html: string, css: string) => void;
  applyComposedDocument: (input: {
    html: string;
    css: string;
    preset?: CanvasPreset;
    title?: string;
    headerTemplateId?: string;
    footerTemplateId?: string;
    headerSlots?: HeaderSlotPayload;
    bodyHtml?: string;
    bodyCss?: string;
  }) => void;
  setPreset: (preset: CanvasPreset) => void;
  setEditMode: (on: boolean) => void;
  setCanvasZoom: (zoom: number) => void;
  resetCanvasZoom: () => void;
  setChatOpen: (open: boolean) => void;
  setDesignOverrideCss: (css: string) => void;
  setFontLinkHref: (href: string) => void;
  setSelection: (snapshot: ElementSnapshot | null) => void;
  registerBridgeActions: (actions: InspectorBridgeActions | null) => void;
  setHeaderSlots: (slots: HeaderSlotPayload) => void;
  loadFixture: (name?: string) => Promise<void>;
  applyHeaderTemplate: (
    templateId: string,
    options?: ApplyHeaderOptions
  ) => Promise<void>;
  swapHeaderTemplate: (templateId: string) => Promise<void>;
  exportComposedHtml: () => void;
  buildSrcdoc: () => string;
};

export const useHtmlCanvasSessionStore = create<HtmlCanvasSessionState>(
  (set, get) => ({
    html: "",
    css: "",
    preset: "linkedin_1_1",
    editMode: true,
    canvasZoom: 1,
    chatOpen: true,
    title: "Infographic",
    designOverrideCss: "",
    fontLinkHref: "",
    loaded: false,
    selection: null,
    bridgeActions: null,

    headerTemplateId: null,
    footerTemplateId: null,
    headerSlots: {},
    bodyHtml: "",
    bodyCss: "",
    templateCss: "",
    headerBusy: false,
    headerError: null,

    setHtmlCss: (html, css) =>
      get().applyComposedDocument({
        html,
        css,
        bodyHtml: extractLegacyBodyHtml(html),
        bodyCss: "",
      }),

    applyComposedDocument: (input) => {
      const state = get();
      const preset = input.preset ?? state.preset;
      const bodyHtml =
        input.bodyHtml?.trim() ??
        extractLegacyBodyHtml(input.html);
      const bodyCss = input.bodyCss?.trim() ?? "";

      set({
        html: input.html,
        css: input.css,
        preset,
        loaded: true,
        selection: null,
        title: input.title ?? state.title,
        headerTemplateId: input.headerTemplateId ?? null,
        footerTemplateId: input.footerTemplateId ?? null,
        headerSlots: input.headerSlots ?? {},
        bodyHtml,
        bodyCss,
        templateCss: input.css,
        headerError: null,
      });
    },

    setPreset: (preset) => {
      const state = get();
      if (state.preset === preset) return;
      set({ preset, selection: null });
      if (state.headerTemplateId) {
        void get().applyHeaderTemplate(state.headerTemplateId, {
          preserveBody: true,
          slots: state.headerSlots,
        });
      }
    },

    setEditMode: (on) => set({ editMode: on, selection: null }),

    setCanvasZoom: (zoom) =>
      set({ canvasZoom: Math.min(2, Math.max(0.25, zoom)) }),

    resetCanvasZoom: () => set({ canvasZoom: 1 }),

    setChatOpen: (open) => set({ chatOpen: open }),

    setDesignOverrideCss: (css) => set({ designOverrideCss: css }),

    setFontLinkHref: (href) => set({ fontLinkHref: href }),

    setSelection: (snapshot) => set({ selection: snapshot }),

    registerBridgeActions: (actions) => set({ bridgeActions: actions }),

    setHeaderSlots: (slots) => set({ headerSlots: slots }),

    loadFixture: async (name = "sample-design-levels") => {
      const fixture = await loadHtmlDesignFixture(name);
      set({
        html: fixture.html,
        css: fixture.css,
        preset: fixture.defaultPreset,
        loaded: true,
        title: "LinkedIn Infographic",
        selection: null,
        headerTemplateId: null,
        headerSlots: {},
        bodyHtml: extractLegacyBodyHtml(fixture.html),
        bodyCss: fixture.css,
        templateCss: "",
        headerError: null,
      });
    },

    applyHeaderTemplate: async (templateId, options) => {
      const state = get();
      set({ headerBusy: true, headerError: null });

      try {
        const composed = await composeHeaderDocument({
          templateId,
          preset: state.preset,
          slots: options?.slots ?? state.headerSlots,
          bodyHtml: state.bodyHtml,
          bodyCss: state.bodyCss || state.css,
          sourceHtml: state.html,
          preserveBody: options?.preserveBody,
        });

        set({
          html: composed.html,
          css: composed.css,
          bodyHtml: composed.bodyHtml,
          bodyCss: composed.bodyCss,
          templateCss: composed.templateCss,
          headerTemplateId: composed.templateId,
          headerSlots: composed.slots,
          loaded: true,
          selection: null,
          headerBusy: false,
        });
      } catch (err) {
        set({
          headerBusy: false,
          headerError: err instanceof Error ? err.message : "Header apply failed",
        });
        throw err;
      }
    },

    swapHeaderTemplate: async (templateId) => {
      const state = get();
      if (state.headerTemplateId === templateId) return;

      await get().applyHeaderTemplate(templateId, {
        preserveBody: true,
      });
    },

    exportComposedHtml: () => {
      const state = get();
      if (!state.html) return;

      const slug = state.headerTemplateId ?? "document";
      const file = buildExportedHtmlFile({
        html: state.html,
        css: state.css,
        preset: state.preset,
        designOverrideCss: state.designOverrideCss,
        fontLinkHref: state.fontLinkHref,
        title: state.title,
        headerTemplateId: state.headerTemplateId,
      });

      downloadHtmlFile(`naplinc-${slug}.html`, file);
    },

    buildSrcdoc: () => {
      const state = get();
      if (!state.html) return "";
      return buildIframeSrcdoc(state.html, state.css, state.preset, {
        editableText: state.editMode,
        designOverrideCss: state.designOverrideCss,
        fontLinkHref: state.fontLinkHref,
      });
    },
  })
);

export function getHtmlCanvasDimensions(preset: CanvasPreset) {
  return CANVAS_DISPLAY[preset];
}

export function useInspectorActions() {
  return useHtmlCanvasSessionStore((s) => s.bridgeActions);
}

export function getSnapshotProp(
  snapshot: ElementSnapshot,
  key: string
) {
  return snapshot.properties[key];
}
