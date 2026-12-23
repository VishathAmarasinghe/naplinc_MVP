"use client";

import type { DomSnapshot } from "@/lib/domSnapshot";
import { validateDomSnapshot } from "@/lib/domSnapshot";

type DomSnapshotPanelProps = {
  snapshot: DomSnapshot | null;
};

export function DomSnapshotPanel({ snapshot }: DomSnapshotPanelProps) {
  if (!snapshot) {
    return (
      <p className="text-sm text-slate-500">
        Run the layout engine to capture DOM snapshot.
      </p>
    );
  }

  const validation = validateDomSnapshot(snapshot);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div
        className={`rounded-lg border px-3 py-2 text-xs ${
          validation.ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-amber-200 bg-amber-50 text-amber-900"
        }`}
      >
        <p className="font-medium">
          Phase 2 validation: {validation.ok ? "pass" : "issues found"}
        </p>
        <ul className="mt-1 list-inside list-disc">
          <li>{validation.nodeCount} nodes with data-id</li>
          <li>
            {validation.withTextContent}/{validation.textNodeCount} text nodes with
            content
          </li>
          <li>{validation.withTypography} text nodes with typography</li>
          <li>{validation.withBoxStyles} containers with box styles</li>
        </ul>
        {validation.issues.length > 0 && (
          <ul className="mt-2 list-inside list-disc text-amber-800">
            {validation.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-100 text-slate-600">
            <tr>
              <th className="px-2 py-1.5 font-medium">id</th>
              <th className="px-2 py-1.5 font-medium">kind</th>
              <th className="px-2 py-1.5 font-medium">text</th>
              <th className="px-2 py-1.5 font-medium">styles</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.nodes.map((node) => (
              <tr key={node.id} className="border-t border-slate-100">
                <td className="px-2 py-1.5 font-mono text-slate-800">{node.id}</td>
                <td className="px-2 py-1.5 text-slate-600">{node.kind}</td>
                <td className="max-w-[140px] truncate px-2 py-1.5 text-slate-600">
                  {node.text ?? "—"}
                </td>
                <td className="px-2 py-1.5 text-slate-500">
                  {[
                    node.computed.typography ? "typography" : null,
                    node.computed.box ? "box" : null,
                    node.computed.image ? "image" : null,
                    node.computed.overflow !== "visible" ? `overflow:${node.computed.overflow}` : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
