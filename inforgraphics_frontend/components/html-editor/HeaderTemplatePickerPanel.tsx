"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { buildIframeSrcdoc } from "@/lib/htmlCanvas/buildIframeSrcdoc";
import {
  getSampleSlotsForTemplate,
  loadHeaderCatalog,
  type HeaderCatalogEntry,
} from "@/lib/templates/headers";
import { cn } from "@/lib/utils";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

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

const GROUP_ACCENT: Record<string, string> = {
  A: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  B: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  C: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  D: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  E: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  F: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  G: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  H: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
};

function HeaderTemplateThumbnail({
  entry,
  preset,
  designOverrideCss,
  fontLinkHref,
}: {
  entry: HeaderCatalogEntry;
  preset: "linkedin_1_1" | "linkedin_4_5";
  designOverrideCss: string;
  fontLinkHref: string;
}) {
  const [srcdoc, setSrcdoc] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadPreview() {
      const { buildHeaderPreviewDocument } = await import(
        "@/lib/templates/headers"
      );
      const slots = getSampleSlotsForTemplate(
        entry.id,
        entry.requiredSlots,
        entry.optionalSlots
      );
      const doc = await buildHeaderPreviewDocument({
        templateId: entry.id,
        slots,
        preset,
      });
      if (cancelled) return;
      setSrcdoc(
        buildIframeSrcdoc(doc.html, doc.css, preset, {
          editableText: false,
          designOverrideCss,
          fontLinkHref,
        })
      );
    }

    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [
    entry.id,
    entry.optionalSlots,
    entry.requiredSlots,
    preset,
    designOverrideCss,
    fontLinkHref,
  ]);

  if (!srcdoc) {
    return (
      <div className="flex h-full items-center justify-center bg-muted/40 text-[9px] text-muted-foreground">
        …
      </div>
    );
  }

  return (
    <iframe
      title={`${entry.name} preview`}
      sandbox="allow-same-origin"
      srcDoc={srcdoc}
      className="pointer-events-none h-full w-full scale-[0.22] origin-top-left border-0"
      style={{ width: 1080, height: 1080 }}
      tabIndex={-1}
    />
  );
}

export function HeaderTemplatePickerPanel() {
  const preset = useHtmlCanvasSessionStore((s) => s.preset);
  const headerTemplateId = useHtmlCanvasSessionStore((s) => s.headerTemplateId);
  const headerBusy = useHtmlCanvasSessionStore((s) => s.headerBusy);
  const headerError = useHtmlCanvasSessionStore((s) => s.headerError);
  const swapHeaderTemplate = useHtmlCanvasSessionStore((s) => s.swapHeaderTemplate);
  const designOverrideCss = useHtmlCanvasSessionStore((s) => s.designOverrideCss);
  const fontLinkHref = useHtmlCanvasSessionStore((s) => s.fontLinkHref);

  const [catalog, setCatalog] = useState<HeaderCatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState<string | "all">("all");
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    loadHeaderCatalog()
      .then((data) => setCatalog(data.templates))
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : "Failed to load templates");
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (activeGroup !== "all" && entry.group !== activeGroup) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [catalog, searchQuery, activeGroup]);

  const selectedEntry = useMemo(
    () => catalog.find((t) => t.id === headerTemplateId) ?? null,
    [catalog, headerTemplateId]
  );

  const handleSelect = useCallback(
    (templateId: string) => {
      void swapHeaderTemplate(templateId);
    },
    [swapHeaderTemplate]
  );

  const groups = useMemo(
    () => [...new Set(catalog.map((entry) => entry.group))].sort(),
    [catalog]
  );

  return (
    <SidebarSection title="Header template" defaultOpen>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Swap the header variant. Body content below the seam is preserved.
      </p>

      {selectedEntry ? (
        <div className="rounded-md border border-border bg-muted/20 px-2.5 py-2">
          <p className="text-[10px] font-medium text-foreground">
            Active: {selectedEntry.name}
          </p>
          <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
            {selectedEntry.id}
          </p>
        </div>
      ) : (
        <p className="text-[10px] text-muted-foreground">
          No template applied — pick one to compose header + body.
        </p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search headers…"
          className="h-8 w-full rounded-md border border-border bg-background py-1 pl-7 pr-2 text-xs"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveGroup("all")}
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
            activeGroup === "all"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground"
          )}
        >
          All
        </button>
        {groups.map((group) => (
          <button
            key={group}
            type="button"
            onClick={() => setActiveGroup(group)}
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
              activeGroup === group
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {group}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-[10px] text-muted-foreground">Loading catalog…</p>
      ) : null}
      {loadError ? (
        <p className="text-[10px] text-destructive">{loadError}</p>
      ) : null}
      {headerError ? (
        <p className="text-[10px] text-destructive">{headerError}</p>
      ) : null}

      <ul className="grid max-h-[min(52vh,420px)] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
        {filtered.map((entry) => {
          const isActive = entry.id === headerTemplateId;
          return (
            <li key={entry.id}>
              <button
                type="button"
                disabled={headerBusy}
                onClick={() => handleSelect(entry.id)}
                className={cn(
                  "group flex w-full flex-col overflow-hidden rounded-md border text-left transition-colors",
                  isActive
                    ? "border-primary ring-1 ring-primary/30"
                    : "border-border hover:border-primary/40"
                )}
              >
                <div className="relative h-[52px] overflow-hidden bg-muted/30">
                  {isActive ? (
                    <HeaderTemplateThumbnail
                      entry={entry}
                      preset={preset}
                      designOverrideCss={designOverrideCss}
                      fontLinkHref={fontLinkHref}
                    />
                  ) : (
                    <div
                      className={cn(
                        "flex h-full flex-col items-center justify-center gap-1 px-1",
                        GROUP_ACCENT[entry.group] ?? "bg-muted"
                      )}
                    >
                      <span className="text-[10px] font-semibold">
                        {entry.group}
                      </span>
                      <span className="line-clamp-1 text-[9px] opacity-80">
                        {GROUP_LABELS[entry.group]}
                      </span>
                    </div>
                  )}
                  {headerBusy && isActive ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-background/60">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    </div>
                  ) : null}
                </div>
                <div className="space-y-0.5 px-2 py-1.5">
                  <span className="line-clamp-2 text-[10px] font-medium leading-tight">
                    {entry.name}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {!loading && filtered.length === 0 ? (
        <p className="text-[10px] text-muted-foreground">No templates match.</p>
      ) : null}
    </SidebarSection>
  );
}
