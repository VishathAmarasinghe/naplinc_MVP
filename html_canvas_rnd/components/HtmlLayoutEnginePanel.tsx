"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CanvasPreset } from "@/lib/canvas/presets";
import { CANVAS_PRESETS } from "@/lib/canvas/presets";
import { loadDesignFixture } from "@/lib/fixtures/loadFixture";
import {
  buildIframeSrcdoc,
  disposeHtmlLayoutResult,
  runHtmlLayoutEngine,
  type HtmlLayoutResult,
} from "@/lib/htmlLayoutEngine";
import { BboxOverlay } from "./BboxOverlay";
import { JsonCodePanel } from "./JsonCodePanel";
import { DesignDocumentPreview } from "./DesignDocumentPreview";
import { InteractiveDesignDocumentPreview } from "./InteractiveDesignDocumentPreview";
import { SceneGraphPanel } from "./SceneGraphPanel";
import { SceneGraphPreview } from "./SceneGraphPreview";
import { IframePreview } from "./IframePreview";
import { ValidationReportPanel } from "./ValidationReportPanel";

type RunState = "idle" | "loading-fixture" | "running" | "ready" | "error";
type DebugTab =
  | "sceneGraph"
  | "designDocument"
  | "designDocumentRoundtrip"
  | "snapshot"
  | "probes"
  | "validation";

export function HtmlLayoutEnginePanel() {
  const [preset, setPreset] = useState<CanvasPreset>("linkedin_1_1");
  const [html, setHtml] = useState("");
  const [css, setCss] = useState("");
  const [runState, setRunState] = useState<RunState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HtmlLayoutResult | null>(null);
  const [debugTab, setDebugTab] = useState<DebugTab>("sceneGraph");
  const [renderMode, setRenderMode] = useState<
    "sceneGraph" | "designDocument" | "designDocumentRoundtrip"
  >("designDocumentRoundtrip");

  const resultRef = useRef<HtmlLayoutResult | null>(null);

  const srcdoc = useMemo(() => {
    if (!html) return "";
    return buildIframeSrcdoc(html, css, preset);
  }, [html, css, preset]);

  const activePreset = CANVAS_PRESETS.find((p) => p.preset === preset)!;

  const loadFixture = useCallback(async () => {
    setRunState("loading-fixture");
    setError(null);
    try {
      const fixture = await loadDesignFixture();
      setHtml(fixture.html);
      setCss(fixture.css);
      setPreset(fixture.defaultPreset);
      setRunState("idle");
    } catch (e) {
      setRunState("error");
      setError(e instanceof Error ? e.message : "Failed to load fixture");
    }
  }, []);

  const runEngine = useCallback(async () => {
    if (!html.trim()) {
      setError("Load a fixture or paste HTML first.");
      return;
    }

    setRunState("running");
    setError(null);

    disposeHtmlLayoutResult(resultRef.current);
    resultRef.current = null;
    setResult(null);

    try {
      const layoutResult = await runHtmlLayoutEngine(
        { html, css, preset },
        { keepIframe: true, stabilityMaxFrames: 12 }
      );

      resultRef.current = layoutResult;
      setResult(layoutResult);
      setRunState("ready");
    } catch (e) {
      setRunState("error");
      setError(e instanceof Error ? e.message : "Layout engine failed");
    }
  }, [html, css, preset]);

  useEffect(() => {
    void loadFixture();
  }, [loadFixture]);

  useEffect(() => {
    return () => {
      disposeHtmlLayoutResult(resultRef.current);
    };
  }, []);

  const sceneGraphJson = useMemo(() => {
    if (!result?.sceneGraph) return "";
    return JSON.stringify(result.sceneGraph, null, 2);
  }, [result]);

  const designDocumentJson = useMemo(() => {
    if (!result?.designDocument) return "";
    return JSON.stringify(result.designDocument, null, 2);
  }, [result]);

  const designDocumentRoundtripJson = useMemo(() => {
    if (!result?.designDocumentRoundtrip) return "";
    return JSON.stringify(result.designDocumentRoundtrip, null, 2);
  }, [result]);

  const designDocumentRoundtripDocumentJson = useMemo(() => {
    if (!result?.designDocumentRoundtrip?.updatedDocument) return "";
    return JSON.stringify(result.designDocumentRoundtrip.updatedDocument, null, 2);
  }, [result]);

  const snapshotJson = useMemo(() => {
    if (!result?.snapshot) return "";
    return JSON.stringify(result.snapshot, null, 2);
  }, [result]);

  const probesJson = useMemo(() => {
    if (!result) return "";
    return JSON.stringify(
      {
        preset: result.preset,
        widthPx: result.widthPx,
        heightPx: result.heightPx,
        stabilizationMs: Math.round(result.stabilizationMs),
        probes: result.probes,
      },
      null,
      2
    );
  }, [result]);

  const validationJson = useMemo(() => {
    if (!result?.validationReport) return "";
    return JSON.stringify(result.validationReport, null, 2);
  }, [result]);

  const validationReport = result?.validationReport ?? null;
  const roundtripValidationReport =
    result?.designDocumentRoundtrip?.validationReport ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Phase 5 · Validation Loop
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Pipeline Validation
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Runs iframe layout → DOM snapshot → scene graph → re-render, then
            compares geometry, content, hierarchy, and style fidelity per node.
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
            Load fixture
          </button>
          <button
            type="button"
            onClick={() => void runEngine()}
            disabled={runState === "running" || !html}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {runState === "running" ? "Running…" : "Run layout engine"}
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-6 xl:grid-cols-2 2xl:grid-cols-3">
        <section className="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Iframe source
          </h2>
          {srcdoc ? (
            <IframePreview
              srcdoc={srcdoc}
              widthPx={activePreset.widthPx}
              heightPx={activePreset.heightPx}
            />
          ) : (
            <p className="text-sm text-slate-500">Load a fixture to preview.</p>
          )}
        </section>

        <section className="flex min-h-[480px] min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 xl:min-h-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Render preview
              </h2>
              <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
                {(
                  [
                    ["designDocument", "DesignDocument"],
                    ["designDocumentRoundtrip", "Round-trip"],
                    ["sceneGraph", "SceneGraph"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setRenderMode(mode)}
                    className={`rounded-md px-2 py-1 ${
                      renderMode === mode
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {renderMode === "sceneGraph" && result?.sceneGraph ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {result.sceneGraph.nodes.length} nodes
              </span>
            ) : renderMode === "designDocument" && result?.designDocument ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {result.designDocument.nodes.length} root node(s)
              </span>
            ) : renderMode === "designDocumentRoundtrip" &&
              result?.designDocumentRoundtrip?.updatedDocument ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {result.designDocumentRoundtrip.updatedDocument.nodes.length} root node(s)
              </span>
            ) : null}
          </div>
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-rows-2">
            <div className="flex min-h-[200px] min-w-0 flex-col overflow-hidden">
              {renderMode === "sceneGraph" ? (
                result?.sceneGraph ? (
                  <SceneGraphPreview sceneGraph={result.sceneGraph} />
                ) : (
                  <p className="text-sm text-slate-500">
                    Run the layout engine to render from scene graph JSON.
                  </p>
                )
              ) : renderMode === "designDocument" ? (
                result?.designDocument ? (
                  <InteractiveDesignDocumentPreview document={result.designDocument} />
                ) : (
                  <p className="text-sm text-slate-500">
                    Run the layout engine to render from DesignDocument JSON.
                  </p>
                )
              ) : result?.designDocumentRoundtrip?.updatedDocument ? (
                <InteractiveDesignDocumentPreview
                  document={result.designDocumentRoundtrip.updatedDocument}
                />
              ) : result?.designDocument ? (
                <InteractiveDesignDocumentPreview document={result.designDocument} />
              ) : (
                <p className="text-sm text-slate-500">
                  Run the layout engine to render from DesignDocument JSON.
                </p>
              )}
            </div>
            <JsonCodePanel
              className="min-h-[200px]"
              title={
                renderMode === "sceneGraph"
                  ? "Rendering JSON"
                  : renderMode === "designDocumentRoundtrip"
                    ? "Round-trip JSON"
                    : "DesignDocument JSON"
              }
              description={
                renderMode === "sceneGraph"
                  ? "SceneGraph v1 — same payload used by the preview above."
                  : renderMode === "designDocumentRoundtrip"
                    ? "DesignDocument → HTML/CSS → iframe → snapshot (Phase 4)."
                  : "DesignDocument v1 — nested tree with flex/grid metadata (Phase 2)."
              }
              value={
                renderMode === "sceneGraph"
                  ? sceneGraphJson
                  : renderMode === "designDocumentRoundtrip"
                    ? designDocumentRoundtripJson
                    : designDocumentJson
              }
              emptyPlaceholder={
                renderMode === "sceneGraph"
                  ? "// Run layout engine to emit rendering JSON"
                  : renderMode === "designDocumentRoundtrip"
                    ? "// Run layout engine to emit round-trip JSON"
                  : "// Run layout engine to emit DesignDocument JSON"
              }
            />
          </div>
        </section>

        <section className="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Normalized bbox overlay
          </h2>
          {result ? (
            <BboxOverlay
              probes={result.probes}
              widthPx={result.widthPx}
              heightPx={result.heightPx}
            />
          ) : (
            <p className="text-sm text-slate-500">
              Run the layout engine to see artboard-relative coordinates.
            </p>
          )}
        </section>

        <section className="flex min-h-[320px] min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 xl:min-h-0">
          <h2 className="text-sm font-semibold text-slate-900">
            Validation report
          </h2>
          <ValidationReportPanel
            report={validationReport}
            roundtripReport={roundtripValidationReport}
          />
        </section>

        <section className="flex min-h-[320px] min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 xl:min-h-0">
          <h2 className="text-sm font-semibold text-slate-900">Scene graph</h2>
          <SceneGraphPanel
            sceneGraph={result?.sceneGraph ?? null}
            snapshot={result?.snapshot ?? null}
          />
        </section>

        <section className="flex min-h-[320px] min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 xl:min-h-0 2xl:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Debug JSON</h2>
            <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
              {(
                [
                  ["sceneGraph", "Rendering JSON"],
                  ["designDocument", "DesignDocument"],
                  ["validation", "Validation"],
                  ["snapshot", "Snapshot"],
                  ["probes", "Probes"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDebugTab(tab)}
                  className={`rounded-md px-2 py-1 ${
                    debugTab === tab
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <dt>State</dt>
            <dd className="font-medium text-slate-900">{runState}</dd>
            <dt>Nodes</dt>
            <dd className="font-medium text-slate-900">
              {result?.sceneGraph.nodes.length ?? "—"}
            </dd>
            <dt>Validation</dt>
            <dd className="font-medium text-slate-900">
              {validationReport
                ? validationReport.ok
                  ? "PASS"
                  : "ATTENTION"
                : "—"}
            </dd>
            <dt>Max bbox Δ</dt>
            <dd className="font-medium text-slate-900">
              {validationReport
                ? `${validationReport.geometry.maxDeltaPx.toFixed(2)}px`
                : "—"}
            </dd>
          </dl>
          <pre className="min-h-[200px] flex-1 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100">
            {debugTab === "validation"
              ? validationJson ||
                "// Run layout engine to emit validation report JSON"
              : debugTab === "sceneGraph"
                ? sceneGraphJson ||
                  "// Run layout engine to emit rendering JSON (SceneGraph v1)"
                : debugTab === "designDocument"
                  ? designDocumentJson ||
                    "// Run layout engine to emit DesignDocument JSON"
                : debugTab === "snapshot"
                  ? snapshotJson ||
                    "// Run layout engine to emit DOM snapshot JSON"
                  : probesJson || "// Run layout engine to emit probes JSON"}
          </pre>
        </section>
      </div>
    </div>
  );
}
