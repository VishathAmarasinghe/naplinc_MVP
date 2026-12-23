export type CanvasPreset = "linkedin_1_1" | "linkedin_4_5";

export type CanvasPresetMeta = {
  preset: CanvasPreset;
  label: string;
  widthPx: number;
  heightPx: number;
  aspect: string;
};

export const CANVAS_PRESETS: CanvasPresetMeta[] = [
  {
    preset: "linkedin_1_1",
    label: "Square (1:1)",
    widthPx: 1080,
    heightPx: 1080,
    aspect: "1 / 1",
  },
  {
    preset: "linkedin_4_5",
    label: "Portrait (4:5)",
    widthPx: 1080,
    heightPx: 1350,
    aspect: "4 / 5",
  },
];

export const CANVAS_DISPLAY: Record<
  CanvasPreset,
  { widthPx: number; heightPx: number }
> = {
  linkedin_1_1: { widthPx: 1080, heightPx: 1080 },
  linkedin_4_5: { widthPx: 1080, heightPx: 1350 },
};

export function getCanvasSize(preset: CanvasPreset): {
  widthPx: number;
  heightPx: number;
} {
  return CANVAS_DISPLAY[preset];
}
