"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArtboardScaledFrame } from "@/components/html-canvas/ArtboardScaledFrame";
import { LinkedInPostTypeSelector } from "@/components/infographics/canvas/LinkedInPostTypeSelector";
import { ColorPalettePanel } from "@/components/infographics/sidebar/color-palette/ColorPalettePanel";
import { TextSettingsPanel } from "@/components/infographics/sidebar/text-settings/TextSettingsPanel";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useHtmlDesignSync } from "@/hooks/useHtmlDesignSync";
import { buildIframeSrcdoc } from "@/lib/htmlCanvas/buildIframeSrcdoc";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import {
  buildSvgDiagramPreviewDocument,
  getSampleSlotsForSvgDiagram,
  loadSvgDiagramCatalog,
  type SvgDiagramCatalogEntry,
  type SvgDiagramSlotPayload,
} from "@/lib/templates/svgDiagrams";
import { cn } from "@/lib/utils";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { CanvasPreset } from "@/types/infographic";

const TYPE_LABELS: Record<string, string> = {
  sequence: "Sequence",
  "timeline-horizontal": "Timeline (H)",
  timeline: "Timeline",
  "timeline-vertical": "Timeline (V)",
  funnel: "Funnel",
  chronology: "Chronology",
  cycle: "Cycle",
  cycle2: "Cycle 2",
  cycle3: "Cycle 3",
  swot: "SWOT",
};

const DEFAULT_TEMPLATE_ID = "timeline1-color-v4--family--3";

export function SvgDiagramTemplateGallery() {
  useHtmlDesignSync();

  const designOverrideCss = useHtmlCanvasSessionStore((s) => s.designOverrideCss);
  const fontLinkHref = useHtmlCanvasSessionStore((s) => s.fontLinkHref);
  const setHtmlCss = useHtmlCanvasSessionStore((s) => s.setHtmlCss);
  const setPreset = useHtmlCanvasSessionStore((s) => s.setPreset);

  const [catalog, setCatalog] = useState<SvgDiagramCatalogEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preset, setLocalPreset] = useState<CanvasPreset>("linkedin_1_1");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewCss, setPreviewCss] = useState("");
  const [slots, setSlots] = useState<SvgDiagramSlotPayload>({ placeholders: {} });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  useEffect(() => {
    loadSvgDiagramCatalog()
      .then((data) => {
        const available = data.templates.filter((t) => t.hasAssets);
        setCatalog(available);
        setCatalogTotal(data.templates.length);
        const defaultEntry =
          available.find((t) => t.id === DEFAULT_TEMPLATE_ID) ??
          available[0] ??
          null;
        if (defaultEntry) setSelectedId(defaultEntry.id);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : "Failed to load catalog");
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedEntry = useMemo(
    () => catalog.find((t) => t.id === selectedId) ?? null,
    [catalog, selectedId]
  );

  const refreshPreview = useCallback(
    async (
      templateId: string,
      slotPayload: SvgDiagramSlotPayload,
      canvasPreset: CanvasPreset
    ) => {
      setLoadError(null);
      try {
        const doc = await buildSvgDiagramPreviewDocument({
          templateId,
          slots: slotPayload,
          preset: canvasPreset,
        });
        setPreviewHtml(doc.html);
        setPreviewCss(doc.css);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Preview failed");
        setPreviewHtml("");
        setPreviewCss("");
      }
    },
    []
  );

  useEffect(() => {
    if (!selectedEntry) return;
    const sample = getSampleSlotsForSvgDiagram(
      selectedEntry.id,
      selectedEntry.placeholderKeys
    );
    setSlots(sample);
    void refreshPreview(selectedEntry.id, sample, preset);
  }, [selectedEntry, preset, refreshPreview]);

  const srcdoc = useMemo(() => {
    if (!previewHtml) return "";
    return buildIframeSrcdoc(previewHtml, previewCss, preset, {
      editableText: true,
      designOverrideCss,
      fontLinkHref,
    });
  }, [previewHtml, previewCss, preset, designOverrideCss, fontLinkHref]);

  const { widthPx, heightPx } = CANVAS_DISPLAY[preset];

  const handleApplyToEditor = () => {
    if (!previewHtml) return;
    setHtmlCss(previewHtml, previewCss);
    setPreset(preset);
  };

  const handlePlaceholderChange = (key: string, value: string) => {
    if (!selectedEntry) return;
    const next: SvgDiagramSlotPayload = {
      ...slots,
      placeholders: { ...slots.placeholders, [key]: value },
    };
    setSlots(next);
    void refreshPreview(selectedEntry.id, next, preset);
  };

  const handleIconChange = (key: string, value: string) => {
    if (!selectedEntry) return;
    const next: SvgDiagramSlotPayload = {
      ...slots,
      icons: { ...(slots.icons ?? {}), [key]: value },
    };
    setSlots(next);
    void refreshPreview(selectedEntry.id, next, preset);
  };

  const availableTypes = useMemo(() => {
    const types = new Set(catalog.map((t) => t.type));
    return [...types].sort((a, b) =>
      (TYPE_LABELS[a] ?? a).localeCompare(TYPE_LABELS[b] ?? b)
    );
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (typeFilter !== "all" && entry.type !== typeFilter) return false;
      if (!q) return true;
      return (
        entry.displayName.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.type.toLowerCase().includes(q) ||
        entry.templateBase.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchQuery, typeFilter]);

  const textKeys = useMemo(
    () =>
      selectedEntry?.placeholderKeys.filter((k) => !k.startsWith("icon_")) ?? [],
    [selectedEntry]
  );

  const iconKeys = useMemo(
    () => selectedEntry?.placeholderKeys.filter((k) => k.startsWith("icon_")) ?? [],
    [selectedEntry]
  );

  return (
    <div className="flex h-screen min-h-0 bg-background text-foreground">
      <aside className="flex w-[min(100vw,300px)] shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground">
        <div className="border-b border-border px-4 py-3">
          <Link
            href="/"
            className="text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            ← Back to editor
          </Link>
          <h1 className="mt-1 text-sm font-semibold">SVG Diagram Templates</h1>
          <p className="text-[10px] text-muted-foreground">
            {catalog.length} templates · {catalogTotal} in registry
          </p>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search SVG diagrams…"
            className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
          />
          <div className="mt-2 flex max-h-24 flex-wrap gap-1 overflow-y-auto">
            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              className={cn(
                "rounded-md px-2 py-1 text-[10px] font-medium",
                typeFilter === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/60 text-muted-foreground hover:bg-muted"
              )}
            >
              All
            </button>
            {availableTypes.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setTypeFilter(filter)}
                className={cn(
                  "rounded-md px-2 py-1 text-[10px] font-medium",
                  typeFilter === filter
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted"
                )}
              >
                {TYPE_LABELS[filter] ?? filter}
              </button>
            ))}
          </div>
          {filteredCatalog.length !== catalog.length ? (
            <p className="mt-1 text-[9px] text-muted-foreground">
              Showing {filteredCatalog.length} of {catalog.length}
            </p>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading catalog…</p>
          ) : null}

          <ul className="space-y-1">
            {filteredCatalog.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={cn(
                    "w-full rounded-md border px-3 py-2 text-left transition-colors",
                    selectedId === entry.id
                      ? "border-primary bg-primary/10"
                      : "border-transparent hover:bg-muted/60"
                  )}
                >
                  <span className="block text-xs font-medium">{entry.displayName}</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">
                    {TYPE_LABELS[entry.type] ?? entry.type} · {entry.count} items
                  </span>
                  <span className="mt-0.5 block font-mono text-[9px] text-muted-foreground">
                    {entry.id}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-border p-3">
          <SidebarSection title="Theme" defaultOpen>
            <ColorPalettePanel />
            <TextSettingsPanel />
          </SidebarSection>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">
              {selectedEntry?.displayName ?? "Select an SVG diagram"}
            </h2>
            <p className="truncate text-[10px] text-muted-foreground">
              {selectedEntry
                ? `${TYPE_LABELS[selectedEntry.type] ?? selectedEntry.type} · ${selectedEntry.width}×${selectedEntry.height}px`
                : "Registry-backed SVG with HTML text overlays"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LinkedInPostTypeSelector value={preset} onChange={setLocalPreset} />
            <button
              type="button"
              disabled={!previewHtml}
              onClick={handleApplyToEditor}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
            >
              Apply to main editor
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 items-center justify-center overflow-auto bg-muted/20 p-6">
            {loadError ? (
              <p className="max-w-md text-center text-xs text-destructive">{loadError}</p>
            ) : null}
            {srcdoc ? (
              <ArtboardScaledFrame
                designWidth={widthPx}
                designHeight={heightPx}
                displayW={Math.min(widthPx * 0.55, 640)}
                displayH={Math.min(heightPx * 0.55, 640)}
                scale={Math.min(640 / widthPx, 640 / heightPx)}
                className="rounded-xl border border-border bg-background shadow-sm"
              >
                <iframe
                  title="SVG diagram template preview"
                  sandbox="allow-same-origin allow-scripts"
                  srcDoc={srcdoc}
                  width={widthPx}
                  height={heightPx}
                  className="block border-0"
                  style={{ width: widthPx, height: heightPx }}
                />
              </ArtboardScaledFrame>
            ) : (
              <p className="text-sm text-muted-foreground">Select a diagram to preview</p>
            )}
          </div>

          <aside className="w-[min(100vw,280px)] shrink-0 overflow-y-auto border-l border-border p-4">
            <SidebarSection title="Sample slots" defaultOpen>
              {selectedEntry ? (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] font-medium text-muted-foreground">
                      title
                    </span>
                    <input
                      type="text"
                      value={slots.title ?? ""}
                      onChange={(e) => {
                        const next = { ...slots, title: e.target.value };
                        setSlots(next);
                        void refreshPreview(selectedEntry.id, next, preset);
                      }}
                      className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                    />
                  </label>
                  {textKeys.map((key) => (
                    <label key={key} className="block space-y-1">
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {key}
                      </span>
                      <textarea
                        value={slots.placeholders[key] ?? ""}
                        onChange={(e) => handlePlaceholderChange(key, e.target.value)}
                        rows={2}
                        className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                      />
                    </label>
                  ))}
                  {iconKeys.map((key) => (
                    <label key={key} className="block space-y-1">
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {key} (icon)
                      </span>
                      <input
                        type="text"
                        value={slots.icons?.[key] ?? ""}
                        onChange={(e) => handleIconChange(key, e.target.value)}
                        className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-muted-foreground">No diagram selected</p>
              )}
            </SidebarSection>

            {selectedEntry ? (
              <SidebarSection title="Metadata" defaultOpen={false}>
                <dl className="space-y-2 text-[10px]">
                  <div>
                    <dt className="text-muted-foreground">Type</dt>
                    <dd>{selectedEntry.type}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Count</dt>
                    <dd>{selectedEntry.count}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Binding profile</dt>
                    <dd className="font-mono">{selectedEntry.bindingProfile}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Placeholders</dt>
                    <dd>{selectedEntry.placeholderKeys.join(", ")}</dd>
                  </div>
                </dl>
              </SidebarSection>
            ) : null}
          </aside>
        </div>
      </main>
    </div>
  );
}
