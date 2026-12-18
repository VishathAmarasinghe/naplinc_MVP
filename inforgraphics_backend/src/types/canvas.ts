import { z } from "zod";

export const canvasPresetSchema = z.enum(["linkedin_1_1", "linkedin_4_5"]);
export type CanvasPreset = z.infer<typeof canvasPresetSchema>;

export type CanvasSpec = {
  preset: CanvasPreset;
  widthPx: number;
  heightPx: number;
  safeArea: { top: number; right: number; bottom: number; left: number };
  globalGrid: { columns: 12; rows: 24 };
};
