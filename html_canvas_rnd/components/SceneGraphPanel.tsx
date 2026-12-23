"use client";

import type { DomSnapshot } from "@/lib/domSnapshot";
import type { SceneGraph } from "@/lib/sceneGraph";
import { validateSceneGraphAgainstSnapshot } from "@/lib/sceneGraph";

type SceneGraphPanelProps = {
  sceneGraph: SceneGraph | null;
  snapshot: DomSnapshot | null;
};

export function SceneGraphPanel({ sceneGraph, snapshot }: SceneGraphPanelProps) {
  if (!sceneGraph || !snapshot) {
    return (
      <p className="text-sm text-slate-500">
        Run the layout engine to build scene graph.
      </p>
    );
  }

  const validation = validateSceneGraphAgainstSnapshot(sceneGraph, snapshot);

  const byType = sceneGraph.nodes.reduce(
    (acc, n) => {
      acc[n.type] = (acc[n.type] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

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
          Phase 3 validation: {validation.ok ? "pass" : "issues found"}
        </p>
        <ul className="mt-1 list-inside list-disc">
          <li>
            {validation.nodeCount}/{validation.snapshotNodeCount} nodes in scene
            graph
          </li>
          <li>Max bbox Δ {validation.maxBboxDeltaPx.toFixed(2)}px</li>
          <li>
            Types:{" "}
            {Object.entries(byType)
              .map(([k, v]) => `${k}(${v})`)
              .join(", ")}
          </li>
        </ul>
        {validation.mismatches.length > 0 && (
          <p className="mt-2 text-amber-800">
            Bbox mismatches:{" "}
            {validation.mismatches.map((m) => `${m.id}(${m.deltaPx.toFixed(1)}px)`).join(", ")}
          </p>
        )}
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
              <th className="px-2 py-1.5 font-medium">type</th>
              <th className="px-2 py-1.5 font-medium">z</th>
              <th className="px-2 py-1.5 font-medium">size</th>
              <th className="px-2 py-1.5 font-medium">payload</th>
            </tr>
          </thead>
          <tbody>
            {[...sceneGraph.nodes]
              .sort((a, b) => a.zIndex - b.zIndex)
              .map((node) => (
                <tr key={node.id} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 font-mono text-slate-800">{node.id}</td>
                  <td className="px-2 py-1.5 text-slate-600">{node.type}</td>
                  <td className="px-2 py-1.5 text-slate-500">{node.zIndex}</td>
                  <td className="px-2 py-1.5 text-slate-500">
                    {Math.round(node.width)}×{Math.round(node.height)}
                  </td>
                  <td className="max-w-[160px] truncate px-2 py-1.5 text-slate-500">
                    {node.type === "text"
                      ? node.content?.slice(0, 40)
                      : node.fills?.length
                        ? `${node.fills.length} fill(s)`
                        : node.children?.length
                          ? `${node.children.length} children`
                          : "—"}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
