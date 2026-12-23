"use client";

import type { PipelineValidationReport } from "@/lib/validation";

type ValidationReportPanelProps = {
  report: PipelineValidationReport | null;
  roundtripReport?: PipelineValidationReport | null;
};

export function ValidationReportPanel({
  report,
  roundtripReport,
}: ValidationReportPanelProps) {
  if (!report) {
    return (
      <p className="text-sm text-slate-500">
        Run the layout engine to generate the validation report.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {roundtripReport ? (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            roundtripReport.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <p className="font-semibold">
            Phase 4 round-trip: {roundtripReport.ok ? "PASS" : "NEEDS ATTENTION"}
          </p>
          <ul className="mt-1 list-inside list-disc">
            {roundtripReport.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div
        className={`rounded-lg border px-3 py-2 text-xs ${
          report.ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-amber-200 bg-amber-50 text-amber-900"
        }`}
      >
        <p className="font-semibold">
          Phase 5 validation: {report.ok ? "PASS" : "NEEDS ATTENTION"}
        </p>
        <ul className="mt-1 list-inside list-disc">
          {report.summary.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
        <div className="rounded-lg border border-slate-200 p-2">
          <p className="font-medium text-slate-800">Stability</p>
          <p>
            {report.stability.stable ? "Stable" : "Unstable"} · Δ{" "}
            {report.stability.deltaPx.toFixed(2)}px
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 p-2">
          <p className="font-medium text-slate-800">Geometry</p>
          <p>
            {report.geometry.passed}/{report.geometry.compared} passed · max Δ{" "}
            {report.geometry.maxDeltaPx.toFixed(2)}px
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 p-2">
          <p className="font-medium text-slate-800">Content</p>
          <p>
            {report.content.passed}/{report.content.compared} text nodes match
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 p-2">
          <p className="font-medium text-slate-800">Styles</p>
          <p>
            {report.styles.ok ? "OK" : `${report.styles.issues.length} issue(s)`}
            {report.styles.warnings.length
              ? ` · ${report.styles.warnings.length} warning(s)`
              : ""}
          </p>
        </div>
      </div>

      {report.geometry.failedIds.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p className="font-medium">Failed bbox tolerance</p>
          <p>{report.geometry.failedIds.join(", ")}</p>
        </div>
      )}

      {report.content.mismatches.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p className="font-medium">Text content mismatches</p>
          <ul className="mt-1 list-inside list-disc">
            {report.content.mismatches.map((m) => (
              <li key={m.id}>{m.id}</li>
            ))}
          </ul>
        </div>
      )}

      {(report.styles.issues.length > 0 || report.styles.warnings.length > 0) && (
        <div className="max-h-32 overflow-auto rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">
          {report.styles.issues.map((issue) => (
            <p key={issue} className="text-red-700">
              {issue}
            </p>
          ))}
          {report.styles.warnings.map((w) => (
            <p key={w} className="text-amber-700">
              {w}
            </p>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-100 text-slate-600">
            <tr>
              <th className="px-2 py-1.5 font-medium">id</th>
              <th className="px-2 py-1.5 font-medium">type</th>
              <th className="px-2 py-1.5 font-medium">Δ px</th>
              <th className="px-2 py-1.5 font-medium">tol</th>
              <th className="px-2 py-1.5 font-medium">ok</th>
            </tr>
          </thead>
          <tbody>
            {report.geometry.nodeDiffs.map((diff) => (
              <tr key={diff.id} className="border-t border-slate-100">
                <td className="px-2 py-1.5 font-mono">{diff.id}</td>
                <td className="px-2 py-1.5">{diff.nodeType}</td>
                <td className="px-2 py-1.5">{diff.deltaPx.toFixed(2)}</td>
                <td className="px-2 py-1.5">{diff.tolerancePx}</td>
                <td className="px-2 py-1.5">
                  {diff.withinTolerance ? "yes" : "no"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
