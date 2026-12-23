"use client";

import { useRef } from "react";
import type { NormalizedElementProbe } from "@/lib/htmlLayoutEngine";
import { useArtboardPreviewSize } from "@/hooks/useArtboardPreviewSize";

type BboxOverlayProps = {
  probes: NormalizedElementProbe[];
  widthPx: number;
  heightPx: number;
  maxDisplayWidth?: number;
};

export function BboxOverlay({
  probes,
  widthPx,
  heightPx,
  maxDisplayWidth = 520,
}: BboxOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { displayW, displayH } = useArtboardPreviewSize(
    containerRef,
    widthPx,
    heightPx,
    maxDisplayWidth
  );

  return (
    <div ref={containerRef} className="flex w-full min-w-0 flex-col gap-2">
      <div
        className="relative shrink-0 overflow-hidden rounded-xl border border-dashed border-indigo-300 bg-slate-50"
        style={{ width: displayW, height: displayH }}
      >
        <svg
          width={displayW}
          height={displayH}
          viewBox={`0 0 ${widthPx} ${heightPx}`}
          preserveAspectRatio="xMidYMid meet"
          className="block h-full w-full"
        >
          {probes.map((probe) => (
            <g key={probe.id}>
              <rect
                x={probe.bbox.x}
                y={probe.bbox.y}
                width={probe.bbox.width}
                height={probe.bbox.height}
                fill="rgba(99, 102, 241, 0.08)"
                stroke="rgba(99, 102, 241, 0.85)"
                strokeWidth={2}
                rx={4}
              />
              <text
                x={probe.bbox.x + 6}
                y={probe.bbox.y + 18}
                fill="#4338ca"
                fontSize={14}
                fontFamily="ui-sans-serif, system-ui, sans-serif"
                fontWeight={600}
              >
                {probe.id}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="text-xs text-slate-500">
        Normalized bboxes ({probes.length} elements with data-id)
      </p>
    </div>
  );
}
