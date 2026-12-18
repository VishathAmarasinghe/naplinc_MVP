import type { ShapeType } from "@/types/shapeStyles";

/** Phase 2 shapes drawn from preset paths (normalized 0–100 viewBox) */
export const PATH_SHAPE_TYPES = [
  "triangle",
  "diamond",
  "hexagon",
  "star",
] as const;

export type PathShapeType = (typeof PATH_SHAPE_TYPES)[number];

export function isPresetPathShape(type: ShapeType): type is PathShapeType {
  return (PATH_SHAPE_TYPES as readonly string[]).includes(type);
}

/**
 * Preset paths in a 100×100 box. Renderer scales uniformly to fit bbox.
 */
const PRESET_PATHS: Record<PathShapeType, string> = {
  triangle: "M 50 8 L 92 92 L 8 92 Z",
  diamond: "M 50 4 L 96 50 L 50 96 L 4 50 Z",
  hexagon: "M 25 8 L 75 8 L 98 50 L 75 92 L 25 92 L 2 50 Z",
  star: "M 50 6 L 61 38 L 94 38 L 67 58 L 78 90 L 50 70 L 22 90 L 33 58 L 6 38 L 39 38 Z",
};

export function getPresetPathD(type: PathShapeType): string {
  return PRESET_PATHS[type];
}

/** Uniform scale + center preset path inside w×h bbox (canvas px) */
export function pathFitTransform(width: number, height: number): string {
  const scale = Math.min(width / 100, height / 100);
  const tx = (width - 100 * scale) / 2;
  const ty = (height - 100 * scale) / 2;
  return `translate(${tx} ${ty}) scale(${scale})`;
}
