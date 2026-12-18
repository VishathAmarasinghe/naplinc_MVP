"use client";

import type { ShapeRenderStyles } from "@/types/shapeStyles";
import {
  buildGlowFilterId,
  GlowFilterDef,
  ShapeGeometryLayers,
  shapeNeedsGlowFilter,
} from "./shapeGeometry";

type ShapeRenderNodeProps = {
  zIndex: number;
  nodeId: string;
  styles: ShapeRenderStyles;
  designWidth: number;
  designHeight: number;
  bboxPercent: {
    left: string;
    top: string;
    width: string;
    height: string;
  };
};

function gradientCoords(angleDeg: number, w: number, h: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const len = Math.sqrt(w * w + h * h) / 2;
  return {
    x1: cx - Math.cos(rad) * len,
    y1: cy - Math.sin(rad) * len,
    x2: cx + Math.cos(rad) * len,
    y2: cy + Math.sin(rad) * len,
  };
}

export function ShapeRenderNode({
  zIndex,
  nodeId,
  styles,
  designWidth,
  designHeight,
  bboxPercent,
}: ShapeRenderNodeProps) {
  const w = Math.max(1, designWidth);
  const h = Math.max(1, designHeight);
  const gradId = `shape-grad-${nodeId}`;
  const shadowFilterId = styles.shadow ? `shape-shadow-${nodeId}` : undefined;
  const glowFilterId = shapeNeedsGlowFilter(styles.stroke)
    ? buildGlowFilterId(nodeId)
    : undefined;

  let fillValue = "none";
  if (styles.fillVariant === "solid" && styles.fillColor) {
    fillValue = styles.fillColor;
  } else if (styles.fillVariant === "gradient") {
    fillValue = `url(#${gradId})`;
  }

  const fill = styles.fillVariant === "transparent" ? "none" : fillValue;

  const filters = [shadowFilterId, glowFilterId].filter(Boolean);
  const groupFilter =
    filters.length > 0
      ? filters.map((id) => `url(#${id})`).join(" ")
      : undefined;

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
          {styles.gradient && (
            <linearGradient
              id={gradId}
              {...gradientCoords(styles.gradient.angle, w, h)}
              gradientUnits="userSpaceOnUse"
            >
              {styles.gradient.stops.map((stop, i) => (
                <stop
                  key={i}
                  offset={`${Math.min(100, Math.max(0, stop.offset * 100))}%`}
                  stopColor={stop.color}
                />
              ))}
            </linearGradient>
          )}
          {styles.shadow && shadowFilterId && (
            <filter
              id={shadowFilterId}
              x="-20%"
              y="-20%"
              width="140%"
              height="140%"
            >
              <feDropShadow
                dx={styles.shadow.offsetX}
                dy={styles.shadow.offsetY}
                stdDeviation={styles.shadow.blur / 2}
                floodColor={styles.shadow.color}
              />
            </filter>
          )}
          {glowFilterId && styles.stroke && (
            <GlowFilterDef
              filterId={glowFilterId}
              blur={styles.stroke.glowBlur ?? 8}
              color={styles.stroke.color}
            />
          )}
        </defs>
        <g filter={groupFilter}>
          <ShapeGeometryLayers
            shapeType={styles.shapeType}
            w={w}
            h={h}
            cornerRadiusPx={styles.cornerRadiusPx}
            fill={fill}
            stroke={styles.stroke}
            strokeInsetPx={styles.strokeInsetPx}
          />
        </g>
      </svg>
    </div>
  );
}
