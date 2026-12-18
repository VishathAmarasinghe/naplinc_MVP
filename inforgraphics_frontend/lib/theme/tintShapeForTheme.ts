import type { CardVariant } from "@/types/cardStyles";
import type { ShapeDefinition } from "@/types/shapeStyles";
import type { DesignThemeTokens } from "./designColors";

function withSolidFill(
  shape: ShapeDefinition,
  color: string
): ShapeDefinition {
  if (shape.fill.variant !== "solid") return shape;
  return {
    ...shape,
    fill: { variant: "solid", color },
  };
}

function withGradient(
  shape: ShapeDefinition,
  from: string,
  to: string
): ShapeDefinition {
  return {
    ...shape,
    fill: {
      variant: "gradient",
      angle: shape.fill.variant === "gradient" ? (shape.fill.angle ?? 135) : 135,
      stops: [
        { offset: 0, color: from },
        { offset: 1, color: to },
      ],
    },
  };
}

function withStroke(
  shape: ShapeDefinition,
  color: string,
  width?: number
): ShapeDefinition {
  return {
    ...shape,
    stroke: {
      style: shape.stroke?.style ?? "solid",
      color,
      width: width ?? shape.stroke?.width ?? 2,
    },
  };
}

/**
 * Maps card preset shapes to the active design palette.
 */
export function applyThemeToShapeDefinition(
  shape: ShapeDefinition,
  tokens: DesignThemeTokens,
  cardVariant?: CardVariant
): ShapeDefinition {
  const variant = cardVariant ?? "flat";

  switch (variant) {
    case "outline":
      return withStroke(
        {
          ...shape,
          fill: { variant: "transparent" },
        },
        tokens.primary,
        shape.stroke?.width ?? 2
      );

    case "gradient":
      return withGradient(shape, tokens.surface, tokens.primary);

    case "glass":
      return withSolidFill(shape, "rgba(255, 255, 255, 0.55)");

    case "elevated":
    case "statistic":
    case "feature":
    case "split":
    case "image":
      return withSolidFill(shape, tokens.surface);

    case "flat":
    default:
      return withSolidFill(shape, tokens.surface);
  }
}

/** Theme-aware defaults for standalone shapes (non-card). */
export function applyThemeToComponentShape(
  shape: ShapeDefinition,
  tokens: DesignThemeTokens
): ShapeDefinition {
  if (shape.fill.variant === "solid") {
    return withSolidFill(shape, shape.fill.color ?? tokens.surface);
  }
  if (shape.fill.variant === "gradient") {
    const stops = shape.fill.stops;
    if (stops.length > 0) {
      return withGradient(shape, tokens.primary, tokens.accent);
    }
  }
  if (shape.fill.variant === "transparent" && shape.stroke) {
    return withStroke(shape, shape.stroke.color ?? tokens.primary);
  }
  return shape;
}
