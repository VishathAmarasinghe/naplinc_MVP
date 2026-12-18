import { isPresetPathShape } from "@/lib/layout/shapePaths";
import type { DesignThemeTokens } from "@/lib/theme/designColors";
import type { ShapeDefinition } from "@/types/shapeStyles";
import type {
  BorderType,
  ResolvedShapeStroke,
  ShapeRenderStyles,
  ShapeStroke,
  ShapeType,
} from "@/types/shapeStyles";

const DEFAULT_FILL = "#E2E8F0";
const DEFAULT_STROKE_COLOR = "#94A3B8";
const DEFAULT_STROKE_WIDTH = 2;

const SHADOW_PRESETS: Record<
  1 | 2 | 3,
  { offsetX: number; offsetY: number; blur: number; color: string }
> = {
  1: { offsetX: 0, offsetY: 2, blur: 6, color: "rgba(15, 23, 42, 0.12)" },
  2: { offsetX: 0, offsetY: 6, blur: 16, color: "rgba(15, 23, 42, 0.16)" },
  3: { offsetX: 0, offsetY: 12, blur: 28, color: "rgba(15, 23, 42, 0.22)" },
};

function resolveCornerRadiusPx(
  shapeType: ShapeType,
  width: number,
  height: number,
  corners?: ShapeDefinition["corners"]
): number {
  const maxRadius = Math.min(width, height) / 2;

  if (shapeType === "pill") {
    return maxRadius;
  }

  if (
    shapeType === "circle" ||
    shapeType === "ellipse" ||
    isPresetPathShape(shapeType)
  ) {
    return 0;
  }

  const requested = corners?.radius ?? 0;
  return Math.max(0, Math.min(requested, maxRadius));
}

function resolveShadow(
  depth: ShapeDefinition["depth"]
): ShapeRenderStyles["shadow"] {
  const variant = depth?.variant ?? "flat";
  if (variant === "flat") return undefined;

  const elevation = depth?.elevation ?? (variant === "elevated" ? 3 : 2);
  const level = Math.min(3, Math.max(1, elevation)) as 1 | 2 | 3;
  return SHADOW_PRESETS[level];
}

function resolveBorderStyle(stroke?: ShapeStroke): BorderType {
  return stroke?.style ?? "solid";
}

function resolveShapeStroke(
  stroke: ShapeStroke | undefined,
  opts: { transparentFill: boolean }
): ResolvedShapeStroke | undefined {
  const style = resolveBorderStyle(stroke);

  if (style === "none") {
    return undefined;
  }

  const color =
    stroke?.color ??
    (opts.transparentFill ? DEFAULT_STROKE_COLOR : DEFAULT_STROKE_COLOR);
  const width = Math.max(1, stroke?.width ?? DEFAULT_STROKE_WIDTH);

  const base: ResolvedShapeStroke = { style, color, width };

  switch (style) {
    case "solid":
      return base;

    case "dashed": {
      const dash = stroke?.dash?.length
        ? stroke.dash
        : [Math.max(4, width * 2.5), Math.max(3, width * 1.8)];
      return { ...base, dashArray: dash.join(" ") };
    }

    case "dotted": {
      const dot = Math.max(1, width * 0.35);
      const gap = Math.max(2, width * 1.4);
      return { ...base, dashArray: `${dot} ${gap}` };
    }

    case "double": {
      const doubleInsetPx = width * 1.25;
      const doubleInnerWidth = Math.max(
        1,
        stroke?.innerWidth ?? Math.round(width * 0.55)
      );
      return { ...base, doubleInsetPx, doubleInnerWidth };
    }

    case "glow": {
      const glowBlur = stroke?.glowBlur ?? Math.max(4, width * 2.5);
      return { ...base, glowBlur };
    }

    default:
      return base;
  }
}

/** Keep stroke + shadow inside the box (used for frame backgrounds). */
export function resolveShapeRenderStylesForFrameBackground(
  shape: ShapeDefinition,
  bbox: { width: number; height: number }
): ShapeRenderStyles {
  const styles = resolveShapeRenderStyles(shape, bbox);
  const strokeWidth = styles.stroke?.width ?? 0;
  const shadowPad = styles.shadow
    ? Math.max(
        Math.abs(styles.shadow.offsetY) + styles.shadow.blur,
        styles.shadow.blur
      )
    : 0;
  const inset = Math.ceil(strokeWidth / 2 + shadowPad);
  if (inset > 0) {
    return { ...styles, strokeInsetPx: inset };
  }
  return styles;
}

export function resolveShapeRenderStyles(
  shape: ShapeDefinition,
  bbox: { width: number; height: number },
  theme?: DesignThemeTokens
): ShapeRenderStyles {
  const defaultFill = theme?.surface ?? DEFAULT_FILL;
  const defaultStroke = theme?.border ?? DEFAULT_STROKE_COLOR;
  const gradientFrom = theme?.primary ?? "#6366F1";
  const gradientTo = theme?.accent ?? "#8B5CF6";
  const { width, height } = bbox;
  const shapeType = shape.type;
  const transparentFill = shape.fill.variant === "transparent";

  const resolvedStroke = resolveShapeStroke(
    shape.stroke
      ? {
          ...shape.stroke,
          color: shape.stroke.color ?? defaultStroke,
        }
      : shape.stroke,
    {
      transparentFill,
    }
  );

  const base: ShapeRenderStyles = {
    shapeType,
    fillVariant: shape.fill.variant,
    fillOpacity: 1,
    cornerRadiusPx: resolveCornerRadiusPx(
      shapeType,
      width,
      height,
      shape.corners
    ),
    depth: shape.depth?.variant ?? "flat",
    shadow: resolveShadow(shape.depth),
    stroke: resolvedStroke,
  };

  if (shape.fill.variant === "solid") {
    return {
      ...base,
      fillColor: shape.fill.color ?? defaultFill,
    };
  }

  if (shape.fill.variant === "gradient") {
    const stops =
      shape.fill.stops.length > 0
        ? shape.fill.stops
        : [
            { offset: 0, color: gradientFrom },
            { offset: 1, color: gradientTo },
          ];
    return {
      ...base,
      gradient: {
        type: "linear",
        angle: shape.fill.angle ?? 135,
        stops,
      },
    };
  }

  return {
    ...base,
    fillOpacity: 0,
    stroke:
      resolvedStroke ??
      (shape.stroke === undefined
        ? resolveShapeStroke(
            {
              style: "solid",
              color: defaultStroke,
              width: DEFAULT_STROKE_WIDTH,
            },
            { transparentFill: true }
          )
        : undefined),
  };
}
