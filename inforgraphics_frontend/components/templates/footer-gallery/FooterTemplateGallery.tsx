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
  buildFooterPreviewDocument,
  getSampleSlotsForTemplate,
  loadFooterCatalog,
  type FooterCatalogEntry,
  type FooterSlotKey,
  type FooterSlotPayload,
} from "@/lib/templates/footers";
import { cn } from "@/lib/utils";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { CanvasPreset } from "@/types/infographic";

const GROUP_LABELS: Record<string, string> = {
  A: "Simple",
  B: "CTA band",
  C: "Creator",
  D: "Proof",
  E: "Premium",
};

const INTENT_LABELS: Record<string, string> = {
  all: "All intents",
  takeaway: "Takeaway",
  conversion: "Conversion",
  follow: "Follow",
  proof: "Proof",
  attribution: "Attribution",
  disclaimer: "Disclaimer",
  premium: "Premium",
};

export function FooterTemplateGallery() {
  useHtmlDesignSync();

  const designOverrideCss = useHtmlCanvasSessionStore((s) => s.designOverrideCss);
  const fontLinkHref = useHtmlCanvasSessionStore((s) => s.fontLinkHref);
  const setHtmlCss = useHtmlCanvasSessionStore((s) => s.setHtmlCss);
  const setPreset = useHtmlCanvasSessionStore((s) => s.setPreset);

  const [catalog, setCatalog] = useState<FooterCatalogEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preset, setLocalPreset] = useState<CanvasPreset>("linkedin_1_1");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewCss, setPreviewCss] = useState("");
  const [slots, setSlots] = useState<FooterSlotPayload>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<"all" | "A" | "B" | "C" | "D" | "E">("all");
  const [intentFilter, setIntentFilter] = useState<string>("all");

  useEffect(() => {
    loadFooterCatalog()
      .then((data) => {
        setCatalog(data.templates);
        const defaultEntry =
          data.templates.find((t) => t.id === "ftr-b-02-dark-contrast-band") ??
          data.templates[0] ??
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
      slotPayload: FooterSlotPayload,
      canvasPreset: CanvasPreset
    ) => {
      setLoadError(null);
      try {
        const doc = await buildFooterPreviewDocument({
          templateId,
          slots: slotPayload,
          preset: canvasPreset,
        });
        setPreviewHtml(doc.html);
        setPreviewCss(doc.css);
        if (!doc.validation.valid) {
          setLoadError(`Slot validation: ${doc.validation.errors.join(", ")}`);
        }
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
    const sample = getSampleSlotsForTemplate(
      selectedEntry.id,
      selectedEntry.requiredSlots,
      selectedEntry.optionalSlots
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

  const handleSlotChange = (key: FooterSlotKey, value: string) => {
    if (!selectedEntry) return;
    const next = { ...slots, [key]: value };
    setSlots(next);
    void refreshPreview(selectedEntry.id, next, preset);
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (groupFilter !== "all" && entry.group !== groupFilter) return false;
      if (intentFilter !== "all" && entry.closureIntent !== intentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [catalog, searchQuery, groupFilter, intentFilter]);

  const slotKeys = useMemo(() => {
    if (!selectedEntry) return [];
    return [...selectedEntry.requiredSlots, ...selectedEntry.optionalSlots];
  }, [selectedEntry]);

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
          <h1 className="mt-1 text-sm font-semibold">Footer Templates</h1>
          <p className="text-[10px] text-muted-foreground">
            Phase 1 · {catalog.length} closure variants
          </p>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search footers…"
            className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
          />
          <div className="mt-2 flex max-h-20 flex-wrap gap-1 overflow-y-auto">
            {(["all", "A", "B", "C", "D", "E"] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setGroupFilter(filter)}
                className={cn(
                  "rounded-md px-2 py-1 text-[10px] font-medium",
                  groupFilter === filter
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted"
                )}
              >
                {filter === "all" ? "All" : GROUP_LABELS[filter]}
              </button>
            ))}
          </div>
          <select
            value={intentFilter}
            onChange={(e) => setIntentFilter(e.target.value)}
            className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
          >
            {Object.entries(INTENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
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
                  <span className="block text-xs font-medium">{entry.name}</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">
                    Group {entry.group} · {GROUP_LABELS[entry.group]}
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
              {selectedEntry?.name ?? "Select a footer"}
            </h2>
            <p className="truncate text-[10px] text-muted-foreground">
              {selectedEntry?.description ?? "Closure band anchored to artboard bottom"}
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
                  title="Footer template preview"
                  sandbox="allow-same-origin allow-scripts"
                  srcDoc={srcdoc}
                  width={widthPx}
                  height={heightPx}
                  className="block border-0"
                  style={{ width: widthPx, height: heightPx }}
                />
              </ArtboardScaledFrame>
            ) : (
              <p className="text-sm text-muted-foreground">Select a footer to preview</p>
            )}
          </div>

          <aside className="w-[min(100vw,280px)] shrink-0 overflow-y-auto border-l border-border p-4">
            <SidebarSection title="Sample slots" defaultOpen>
              {selectedEntry ? (
                <div className="space-y-2">
                  {slotKeys.map((key) => (
                    <label key={key} className="block space-y-1">
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {key}
                        {selectedEntry.requiredSlots.includes(key) ? " *" : ""}
                      </span>
                      <input
                        type="text"
                        value={typeof slots[key] === "string" ? slots[key] : ""}
                        onChange={(e) => handleSlotChange(key, e.target.value)}
                        className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-muted-foreground">No footer selected</p>
              )}
            </SidebarSection>

            {selectedEntry ? (
              <SidebarSection title="Metadata" defaultOpen={false}>
                <dl className="space-y-2 text-[10px]">
                  <div>
                    <dt className="text-muted-foreground">Group</dt>
                    <dd>
                      {selectedEntry.group} — {GROUP_LABELS[selectedEntry.group]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Closure intent</dt>
                    <dd>{selectedEntry.closureIntent}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Visual weight</dt>
                    <dd>{selectedEntry.selectionHints.visualWeight}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Required slots</dt>
                    <dd>{selectedEntry.requiredSlots.join(", ")}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Tags</dt>
                    <dd>{selectedEntry.tags.join(", ")}</dd>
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
