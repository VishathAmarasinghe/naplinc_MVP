import type { FrameRenderStyles } from "@/types/frameStyles";
import type { ShapeDefinition } from "@/types/shapeStyles";

const DEFAULT_FRAME_PADDING_PX = 12;

export function defaultFramePaddingPx(): number {
  return DEFAULT_FRAME_PADDING_PX;
}

function cornerRadiusFromBackground(background: ShapeDefinition): number {
  const radius = background.corners?.radius;
  if (typeof radius === "number" && radius >= 0) {
    return radius;
  }
  if (background.type === "pill" || background.type === "circle") {
    return 9999;
  }
  return 0;
}

export function resolveFrameRenderStyles(
  background: ShapeDefinition,
  paddingPx?: number
): FrameRenderStyles {
  return {
    clip: true,
    borderRadiusPx: cornerRadiusFromBackground(background),
    paddingPx: paddingPx ?? DEFAULT_FRAME_PADDING_PX,
  };
}
