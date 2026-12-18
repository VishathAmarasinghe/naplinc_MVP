import {
  getPresetPathD,
  isPresetPathShape,
  pathFitTransform,
} from "@/lib/layout/shapePaths";
import type {
  ResolvedShapeStroke,
  ShapeRenderStyles,
  ShapeType,
} from "@/types/shapeStyles";

type GeometryProps = {
  shapeType: ShapeType;
  w: number;
  h: number;
  cornerRadiusPx: number;
  fill: string;
  stroke?: ResolvedShapeStroke;
  strokeInsetPx?: number;
};

function strokeLinecap(style?: ResolvedShapeStroke["style"]) {
  return style === "dotted" ? "round" : "butt";
}

function baseStrokeProps(stroke: ResolvedShapeStroke) {
  return {
    stroke: stroke.color,
    strokeWidth: stroke.width,
    strokeDasharray: stroke.dashArray,
    strokeLinecap: strokeLinecap(stroke.style) as "butt" | "round",
    strokeLinejoin: "round" as const,
  };
}

function PrimitiveShape({
  shapeType,
  w,
  h,
  cornerRadiusPx,
  fill,
  strokeProps,
  inset = 0,
}: {
  shapeType: ShapeType;
  w: number;
  h: number;
  cornerRadiusPx: number;
  fill: string;
  strokeProps: ReturnType<typeof baseStrokeProps> | { stroke: "none" };
  inset?: number;
}) {
  const iw = Math.max(1, w - inset * 2);
  const ih = Math.max(1, h - inset * 2);
  const rx = Math.max(0, Math.min(cornerRadiusPx - inset, iw / 2, ih / 2));

  if (shapeType === "circle") {
    const r = Math.min(iw, ih) / 2;
    return (
      <circle
        cx={inset + iw / 2}
        cy={inset + ih / 2}
        r={r}
        fill={fill}
        {...strokeProps}
      />
    );
  }

  if (shapeType === "ellipse") {
    return (
      <ellipse
        cx={inset + iw / 2}
        cy={inset + ih / 2}
        rx={iw / 2}
        ry={ih / 2}
        fill={fill}
        {...strokeProps}
      />
    );
  }

  return (
    <rect
      x={inset}
      y={inset}
      width={iw}
      height={ih}
      rx={rx}
      ry={rx}
      fill={fill}
      {...strokeProps}
    />
  );
}

function PathShape({
  shapeType,
  w,
  h,
  fill,
  strokeProps,
  inset = 0,
}: {
  shapeType: ShapeType;
  w: number;
  h: number;
  fill: string;
  strokeProps: ReturnType<typeof baseStrokeProps> | { stroke: "none" };
  inset?: number;
}) {
  if (!isPresetPathShape(shapeType)) return null;

  const scale = Math.min((w - inset * 2) / 100, (h - inset * 2) / 100);
  const tx = inset + (w - inset * 2 - 100 * scale) / 2;
  const ty = inset + (h - inset * 2 - 100 * scale) / 2;

  return (
    <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
      <path d={getPresetPathD(shapeType)} fill={fill} {...strokeProps} />
    </g>
  );
}

export function ShapeGeometryLayers({
  shapeType,
  w,
  h,
  cornerRadiusPx,
  fill,
  stroke,
  strokeInsetPx = 0,
}: GeometryProps) {
  const edgeInset = strokeInsetPx > 0 ? strokeInsetPx : 0;
  const noStroke = { stroke: "none" as const };
  const usePath = isPresetPathShape(shapeType);

  if (!stroke || stroke.style === "none") {
    return usePath ? (
      <PathShape
        shapeType={shapeType}
        w={w}
        h={h}
        fill={fill}
        strokeProps={noStroke}
      />
    ) : (
      <PrimitiveShape
        shapeType={shapeType}
        w={w}
        h={h}
        cornerRadiusPx={cornerRadiusPx}
        fill={fill}
        strokeProps={noStroke}
      />
    );
  }

  if (stroke.style === "double") {
    const inset =
      (stroke.doubleInsetPx ?? stroke.width * 1.25) + edgeInset;
    const innerWidth = stroke.doubleInnerWidth ?? Math.max(1, stroke.width * 0.55);
    const outerProps = baseStrokeProps(stroke);
    const innerProps = {
      ...baseStrokeProps({ ...stroke, width: innerWidth }),
    };

    return (
      <>
        {usePath ? (
          <>
            <PathShape
              shapeType={shapeType}
              w={w}
              h={h}
              fill={fill}
              strokeProps={noStroke}
            />
            <PathShape
              shapeType={shapeType}
              w={w}
              h={h}
              fill="none"
              strokeProps={outerProps}
            />
            <PathShape
              shapeType={shapeType}
              w={w}
              h={h}
              fill="none"
              strokeProps={innerProps}
              inset={inset}
            />
          </>
        ) : (
          <>
            <PrimitiveShape
              shapeType={shapeType}
              w={w}
              h={h}
              cornerRadiusPx={cornerRadiusPx}
              fill={fill}
              strokeProps={noStroke}
            />
            <PrimitiveShape
              shapeType={shapeType}
              w={w}
              h={h}
              cornerRadiusPx={cornerRadiusPx}
              fill="none"
              strokeProps={outerProps}
              inset={edgeInset}
            />
            <PrimitiveShape
              shapeType={shapeType}
              w={w}
              h={h}
              cornerRadiusPx={cornerRadiusPx}
              fill="none"
              strokeProps={innerProps}
              inset={inset}
            />
          </>
        )}
      </>
    );
  }

  const props = baseStrokeProps(stroke);

  return usePath ? (
    <PathShape
      shapeType={shapeType}
      w={w}
      h={h}
      fill={fill}
      strokeProps={props}
      inset={edgeInset}
    />
  ) : (
    <PrimitiveShape
      shapeType={shapeType}
      w={w}
      h={h}
      cornerRadiusPx={cornerRadiusPx}
      fill={fill}
      strokeProps={props}
      inset={edgeInset}
    />
  );
}

export function shapeNeedsGlowFilter(stroke?: ResolvedShapeStroke): boolean {
  return stroke?.style === "glow";
}

export function buildGlowFilterId(nodeId: string): string {
  return `shape-glow-${nodeId}`;
}

export function GlowFilterDef({
  filterId,
  blur,
  color,
}: {
  filterId: string;
  blur: number;
  color: string;
}) {
  return (
    <filter
      id={filterId}
      x="-50%"
      y="-50%"
      width="200%"
      height="200%"
      colorInterpolationFilters="sRGB"
    >
      <feGaussianBlur in="SourceAlpha" stdDeviation={blur} result="blur" />
      <feFlood floodColor={color} floodOpacity="0.85" result="glowColor" />
      <feComposite in="glowColor" in2="blur" operator="in" result="softGlow" />
      <feMerge>
        <feMergeNode in="softGlow" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}
