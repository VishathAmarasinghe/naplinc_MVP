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
import {
  buildHeaderPreviewDocument,
  getSampleSlotsForTemplate,
  loadHeaderCatalog,
  type HeaderCatalogEntry,
  type HeaderSlotPayload,
} from "@/lib/templates/headers";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import { cn } from "@/lib/utils";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { CanvasPreset } from "@/types/infographic";

const GROUP_LABELS: Record<string, string> = {
  A: "Simple",
  B: "Highlight",
  C: "Number",
  D: "Metrics",
  E: "Question",
  F: "Split",
  G: "Creator",
  H: "Premium",
};

export function HeaderTemplateGallery() {
  useHtmlDesignSync();

  const designOverrideCss = useHtmlCanvasSessionStore((s) => s.designOverrideCss);
  const fontLinkHref = useHtmlCanvasSessionStore((s) => s.fontLinkHref);
  const applyHeaderTemplate = useHtmlCanvasSessionStore(
    (s) => s.applyHeaderTemplate
  );
  const setPreset = useHtmlCanvasSessionStore((s) => s.setPreset);

  const [catalog, setCatalog] = useState<HeaderCatalogEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preset, setLocalPreset] = useState<CanvasPreset>("linkedin_1_1");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewCss, setPreviewCss] = useState("");
  const [slots, setSlots] = useState<HeaderSlotPayload>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadHeaderCatalog()
      .then((data) => {
        setCatalog(data.templates);
        if (data.templates[0]) {
          setSelectedId(data.templates[0].id);
        }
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
    async (templateId: string, slotPayload: HeaderSlotPayload, canvasPreset: CanvasPreset) => {
      setLoadError(null);
      try {
        const doc = await buildHeaderPreviewDocument({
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
    if (!selectedEntry || !previewHtml) return;
    void applyHeaderTemplate(selectedEntry.id, {
      slots,
      preserveBody: true,
    }).then(() => {
      setPreset(preset);
    });
  };

  const handleSlotChange = (key: string, value: string) => {
    if (!selectedEntry) return;
    const next = { ...slots, [key]: value };
    setSlots(next);
    void refreshPreview(selectedEntry.id, next, preset);
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  }, [catalog, searchQuery]);

  const grouped = useMemo(() => {
    const map = new Map<string, HeaderCatalogEntry[]>();
    for (const entry of filteredCatalog) {
      const list = map.get(entry.group) ?? [];
      list.push(entry);
      map.set(entry.group, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filteredCatalog]);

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
          <h1 className="mt-1 text-sm font-semibold">Header Templates</h1>
          <p className="text-[10px] text-muted-foreground">
            Phase 1 library · {catalog.length} templates
          </p>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates…"
            className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading catalog…</p>
          ) : null}

          {grouped.map(([group, entries]) => (
            <div key={group} className="mb-4">
              <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Group {group} — {GROUP_LABELS[group] ?? group}
              </p>
              <ul className="space-y-1">
                {entries.map((entry) => (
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
                        {entry.id}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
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
              {selectedEntry?.name ?? "Select a template"}
            </h2>
            <p className="truncate text-[10px] text-muted-foreground">
              {selectedEntry?.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LinkedInPostTypeSelector
              value={preset}
              onChange={setLocalPreset}
            />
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
                  title="Header template preview"
                  sandbox="allow-same-origin allow-scripts"
                  srcDoc={srcdoc}
                  width={widthPx}
                  height={heightPx}
                  className="block border-0"
                  style={{ width: widthPx, height: heightPx }}
                />
              </ArtboardScaledFrame>
            ) : (
              <p className="text-sm text-muted-foreground">Select a template to preview</p>
            )}
          </div>

          <aside className="w-[min(100vw,260px)] shrink-0 overflow-y-auto border-l border-border p-4">
            <SidebarSection title="Sample slots" defaultOpen>
              {selectedEntry ? (
                <div className="space-y-2">
                  {[...selectedEntry.requiredSlots, ...selectedEntry.optionalSlots].map(
                    (key) => (
                      <label key={key} className="block space-y-1">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {key}
                          {selectedEntry.requiredSlots.includes(key) ? " *" : ""}
                        </span>
                        <input
                          type="text"
                          value={slots[key] ?? ""}
                          onChange={(e) => handleSlotChange(key, e.target.value)}
                          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                        />
                      </label>
                    )
                  )}
                </div>
              ) : (
                <p className="text-[10px] text-muted-foreground">No template selected</p>
              )}
            </SidebarSection>

            {selectedEntry ? (
              <SidebarSection title="Metadata" defaultOpen={false}>
                <dl className="space-y-2 text-[10px]">
                  <div>
                    <dt className="text-muted-foreground">ID</dt>
                    <dd className="font-mono">{selectedEntry.id}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Required</dt>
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
