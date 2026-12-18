"use client";

import type { ConnectorRenderStyles } from "@/types/connectorStyles";

type ConnectorRenderNodeProps = {
  zIndex: number;
  nodeId: string;
  styles: ConnectorRenderStyles;
  designWidth: number;
  designHeight: number;
  bboxPercent: {
    left: string;
    top: string;
    width: string;
    height: string;
  };
};

function ChevronHead({
  x2,
  y2,
  x1,
  y1,
  size,
  color,
  strokeWidth,
}: {
  x2: number;
  y2: number;
  x1: number;
  y1: number;
  size: number;
  color: string;
  strokeWidth: number;
}) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const wing = size * 0.45;
  const tipX = x2;
  const tipY = y2;
  const backX = tipX - Math.cos(angle) * size;
  const backY = tipY - Math.sin(angle) * size;
  const leftX = backX + Math.cos(angle + Math.PI / 2) * wing;
  const leftY = backY + Math.sin(angle + Math.PI / 2) * wing;
  const rightX = backX + Math.cos(angle - Math.PI / 2) * wing;
  const rightY = backY + Math.sin(angle - Math.PI / 2) * wing;

  return (
    <polyline
      points={`${leftX},${leftY} ${tipX},${tipY} ${rightX},${rightY}`}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export function ConnectorRenderNode({
  zIndex,
  nodeId,
  styles,
  designWidth,
  designHeight,
  bboxPercent,
}: ConnectorRenderNodeProps) {
  const w = Math.max(1, designWidth);
  const h = Math.max(1, designHeight);
  const markerId = `arrowhead-${nodeId}`;
  const { x1, y1, x2, y2, stroke, dashArray } = styles;
  const showMarker =
    styles.connectorKind === "arrow" && styles.head === "triangle";
  const useChevron =
    styles.connectorKind === "arrow" && styles.head === "chevron";

  let lineX2 = x2;
  let lineY2 = y2;
  if (useChevron) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const inset = styles.headSize * 0.9;
    lineX2 = x2 - (dx / len) * inset;
    lineY2 = y2 - (dy / len) * inset;
  }

  return (
    <div
      className="pointer-events-none absolute"
      style={{ ...bboxPercent, zIndex }}
      aria-hidden
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        className="block overflow-visible"
      >
        <defs>
          {showMarker && (
            <marker
              id={markerId}
              markerWidth={styles.headSize}
              markerHeight={styles.headSize}
              refX={styles.headSize * 0.92}
              refY={styles.headSize / 2}
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <polygon
                points={`0 0, ${styles.headSize} ${styles.headSize / 2}, 0 ${styles.headSize}`}
                fill={stroke.color}
              />
            </marker>
          )}
        </defs>
        <line
          x1={x1}
          y1={y1}
          x2={lineX2}
          y2={lineY2}
          stroke={stroke.color}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeDasharray={dashArray}
          markerEnd={showMarker ? `url(#${markerId})` : undefined}
        />
        {useChevron && (
          <ChevronHead
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            size={styles.headSize}
            color={stroke.color}
            strokeWidth={stroke.width}
          />
        )}
      </svg>
    </div>
  );
}
