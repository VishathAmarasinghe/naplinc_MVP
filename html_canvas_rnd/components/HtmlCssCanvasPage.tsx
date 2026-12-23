"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CanvasPreset } from "@/lib/canvas/presets";
import { CANVAS_PRESETS } from "@/lib/canvas/presets";
import { loadDesignFixture } from "@/lib/fixtures/loadFixture";
import { buildIframeSrcdoc } from "@/lib/htmlLayoutEngine";
import { IframePreview } from "./IframePreview";

type RunState = "idle" | "loading" | "ready" | "error";

export function HtmlCssCanvasPage() {
  const [preset, setPreset] = useState<CanvasPreset>("linkedin_1_1");
  const [html, setHtml] = useState("");
  const [css, setCss] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [runState, setRunState] = useState<RunState>("idle");
  const [error, setError] = useState<string | null>(null);

  const activePreset = CANVAS_PRESETS.find((p) => p.preset === preset)!;

  const srcdoc = useMemo(() => {
    if (!html) return "";
    return buildIframeSrcdoc(html, css, preset, { editableText: editMode });
  }, [html, css, preset, editMode]);

  const loadFixture = useCallback(async () => {
    setRunState("loading");
    setError(null);
    try {
      const fixture = await loadDesignFixture();
      setHtml(fixture.html);
      setCss(fixture.css);
      setPreset(fixture.defaultPreset);
      setRunState("ready");
    } catch (e) {
      setRunState("error");
      setError(e instanceof Error ? e.message : "Failed to load fixture");
    }
  }, []);

  useEffect(() => {
    void loadFixture();
  }, [loadFixture]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            HTML/CSS Canvas
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Iframe Source Preview
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Pure HTML/CSS rendering in the iframe sandbox. Use this to verify the
            source design at 1:1 and 4:5 before snapshot/JSON conversion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as CanvasPreset)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
          >
            {CANVAS_PRESETS.map((p) => (
              <option key={p.preset} value={p.preset}>
                {p.label} ({p.widthPx}×{p.heightPx})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadFixture()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Reload fixture
          </button>

          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`rounded-lg border px-4 py-2 text-sm font-medium ${
              editMode
                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
            }`}
          >
            {editMode ? "Edit mode: On" : "Edit mode: Off"}
          </button>
        </div>
      </header>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <section className="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Iframe canvas ({activePreset.widthPx}×{activePreset.heightPx})
          </h2>
          <span className="text-xs text-slate-500">
            {runState}
            {editMode
              ? " · click text to edit, use color picker to change text color"
              : ""}
          </span>
        </div>

        <IframePreview
          srcdoc={srcdoc}
          widthPx={activePreset.widthPx}
          heightPx={activePreset.heightPx}
          maxDisplayWidth={980}
          allowScripts={editMode}
        />
      </section>
    </div>
  );
}

