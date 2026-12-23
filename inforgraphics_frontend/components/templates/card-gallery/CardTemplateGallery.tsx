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
  buildCardPreviewDocument,
  getSampleSlotsForCard,
  loadCardCatalog,
  type CardCatalogEntry,
  type CardSlotPayload,
} from "@/lib/templates/cards";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import { cn } from "@/lib/utils";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { CanvasPreset } from "@/types/infographic";

const TYPE_LABELS: Record<string, string> = {
  "1": "Stat list",
  "2": "Rules list",
  "3": "Ranking table",
  "4": "Lottery list",
  "5": "Formula grid",
  "6": "Feature row",
  "7": "Process steps",
  "8": "Comment multipliers",
  "9": "Outlier post",
  "10": "State of LinkedIn",
  "11": "Timeline workflow",
  "12": "App integrations",
  "13": "AI citation rules",
  "14": "Significance list",
  "15": "Perspective split",
  "16": "Before / after",
  "17": "Ship grid",
  "18": "Brand setup",
  "19": "Ranked columns",
  "20": "Dept module",
  "21": "Profile spotlight",
  "22": "Inside split",
  "23": "Use case list",
  "24": "Pricing spotlight",
  "25": "Capability matrix",
  "26": "Learning directory",
  "27": "Status panel",
  "28": "Citation blueprint",
  "29": "Business model split",
  "30": "Roadmap timeline",
  "31": "Model selection",
  "32": "Funnel pyramid",
  "33": "Input / output matrix",
  "34": "SEO comparison",
  "35": "Domain metrics",
  "36": "Dual track",
  "37": "Audit sheet",
};

export function CardTemplateGallery() {
  useHtmlDesignSync();

  const designOverrideCss = useHtmlCanvasSessionStore((s) => s.designOverrideCss);
  const fontLinkHref = useHtmlCanvasSessionStore((s) => s.fontLinkHref);
  const setHtmlCss = useHtmlCanvasSessionStore((s) => s.setHtmlCss);
  const setPreset = useHtmlCanvasSessionStore((s) => s.setPreset);

  const [catalog, setCatalog] = useState<CardCatalogEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preset, setLocalPreset] = useState<CanvasPreset>("linkedin_1_1");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewCss, setPreviewCss] = useState("");
  const [slots, setSlots] = useState<CardSlotPayload>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadCardCatalog()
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
    async (templateId: string, slotPayload: CardSlotPayload, canvasPreset: CanvasPreset) => {
      setLoadError(null);
      try {
        const doc = await buildCardPreviewDocument({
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
    const sample = getSampleSlotsForCard(
      selectedEntry.id,
      selectedEntry.requiredSlots,
      selectedEntry.optionalSlots
    );
    setSlots(sample);
    void refreshPreview(selectedEntry.id, sample, preset);
  }, [selectedEntry, preset, refreshPreview]);

  const artboardHtml = useMemo(() => {
    if (!previewHtml) return "";
    return `<div class="artboard crd-preview-artboard" data-type="container"><div class="crd-preview-stage" data-type="container">${previewHtml}</div></div>`;
  }, [previewHtml]);

  const artboardCss = useMemo(
    () =>
      `${previewCss}
.crd-preview-artboard {
  position: absolute;
  inset: 0;
  background: var(--bg);
  padding: 40px 32px;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  overflow: auto;
}
.crd-preview-stage {
  width: min(100%, 960px);
}`,
    [previewCss]
  );

  const srcdoc = useMemo(() => {
    if (!artboardHtml) return "";
    return buildIframeSrcdoc(artboardHtml, artboardCss, preset, {
      editableText: true,
      designOverrideCss,
      fontLinkHref,
    });
  }, [artboardHtml, artboardCss, preset, designOverrideCss, fontLinkHref]);

  const { widthPx, heightPx } = CANVAS_DISPLAY[preset];

  const handleApplyToEditor = () => {
    if (!previewHtml) return;
    setHtmlCss(artboardHtml, artboardCss);
    setPreset(preset);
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
        entry.infoFormat.toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  }, [catalog, searchQuery]);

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
          <h1 className="mt-1 text-sm font-semibold">Card Templates</h1>
          <p className="text-[10px] text-muted-foreground">
            From cards_templates1.html · {catalog.length} templates
          </p>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search cards…"
            className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
          />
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
                    Type {entry.sourceType} · {TYPE_LABELS[entry.group] ?? entry.infoFormat}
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
              {selectedEntry?.name ?? "Select a card"}
            </h2>
            <p className="truncate text-[10px] text-muted-foreground">
              {selectedEntry?.description}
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
                  title="Card template preview"
                  sandbox="allow-same-origin allow-scripts"
                  srcDoc={srcdoc}
                  width={widthPx}
                  height={heightPx}
                  className="block border-0"
                  style={{ width: widthPx, height: heightPx }}
                />
              </ArtboardScaledFrame>
            ) : (
              <p className="text-sm text-muted-foreground">Select a card to preview</p>
            )}
          </div>

          <aside className="w-[min(100vw,280px)] shrink-0 overflow-y-auto border-l border-border p-4">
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
                          value={
                            typeof slots[key] === "string" ? slots[key] : ""
                          }
                          onChange={(e) => handleSlotChange(key, e.target.value)}
                          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                        />
                      </label>
                    )
                  )}
                  {selectedEntry.repeatable
                    ? Object.entries(selectedEntry.repeatable).map(
                        ([repeatKey, config]) => {
                          const items = slots[repeatKey];
                          const count = Array.isArray(items) ? items.length : 0;
                          return (
                            <div
                              key={repeatKey}
                              className="rounded-md border border-border bg-muted/30 px-2.5 py-2"
                            >
                              <p className="text-[10px] font-medium text-foreground">
                                {repeatKey}[] — {count} subcards
                              </p>
                              <p className="mt-0.5 text-[9px] text-muted-foreground">
                                Min {config.min}, max {config.max}. Required per
                                item: {config.itemSlots.required.join(", ")}
                              </p>
                            </div>
                          );
                        }
                      )
                    : null}
                </div>
              ) : (
                <p className="text-[10px] text-muted-foreground">No card selected</p>
              )}
            </SidebarSection>

            {selectedEntry ? (
              <SidebarSection title="Metadata" defaultOpen={false}>
                <dl className="space-y-2 text-[10px]">
                  <div>
                    <dt className="text-muted-foreground">Info format</dt>
                    <dd>{selectedEntry.infoFormat}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Accent</dt>
                    <dd>{selectedEntry.accent}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Source</dt>
                    <dd>Type {selectedEntry.sourceType}</dd>
                  </div>
                  {selectedEntry.repeatable ? (
                    <div>
                      <dt className="text-muted-foreground">Repeatable</dt>
                      <dd>{Object.keys(selectedEntry.repeatable).join(", ")}</dd>
                    </div>
                  ) : null}
                </dl>
              </SidebarSection>
            ) : null}
          </aside>
        </div>
      </main>
    </div>
  );
}
