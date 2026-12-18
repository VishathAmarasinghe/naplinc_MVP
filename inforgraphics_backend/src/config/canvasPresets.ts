import type { CanvasPreset, CanvasSpec } from "../types/canvas";

export const CANVAS_PRESETS: Record<CanvasPreset, CanvasSpec> = {
  linkedin_1_1: {
    preset: "linkedin_1_1",
    widthPx: 1080,
    heightPx: 1080,
    safeArea: { top: 20, right: 20, bottom: 20, left: 20 },
    globalGrid: { columns: 12, rows: 24 },
  },
  linkedin_4_5: {
    preset: "linkedin_4_5",
    widthPx: 1080,
    heightPx: 1350,
    safeArea: { top: 20, right: 20, bottom: 20, left: 20 },
    globalGrid: { columns: 12, rows: 24 },
  },
};

export function getCanvasSpec(preset: CanvasPreset): CanvasSpec {
  return CANVAS_PRESETS[preset];
}
