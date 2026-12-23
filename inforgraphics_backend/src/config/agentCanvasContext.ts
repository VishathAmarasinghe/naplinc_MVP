import type { AgentCanvasContext } from "../types/agentCanvasContext";
import type { CanvasPreset } from "../types/canvas";
import { canvasPresetSchema } from "../types/canvas";

/** Matches infographic artboard padding used in footer/header composition. */
export const HTML_ARTBOARD_SAFE_PADDING = {
  top: 34,
  horizontal: 38,
  bottom: 28,
} as const;

const PRESET_META: Record<
  CanvasPreset,
  { aspectRatio: string; label: string; dimensions: string; widthPx: number; heightPx: number }
> = {
  linkedin_1_1: {
    aspectRatio: "1 / 1",
    label: "Square post",
    dimensions: "1080 × 1080",
    widthPx: 1080,
    heightPx: 1080,
  },
  linkedin_4_5: {
    aspectRatio: "4 / 5",
    label: "Portrait post",
    dimensions: "1080 × 1350",
    widthPx: 1080,
    heightPx: 1350,
  },
};

const THEME_TOKEN_NAMES = [
  "--bg",
  "--ink",
  "--accent",
  "--card-bg",
  "--muted",
  "--border",
] as const;

export function parseCanvasPreset(
  value: string | undefined,
  fallback: CanvasPreset = "linkedin_1_1"
): CanvasPreset {
  const parsed = canvasPresetSchema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

export function getAgentCanvasContext(
  preset: CanvasPreset = "linkedin_1_1"
): AgentCanvasContext {
  const meta = PRESET_META[preset];
  return {
    preset,
    widthPx: meta.widthPx,
    heightPx: meta.heightPx,
    aspectRatio: meta.aspectRatio,
    label: meta.label,
    dimensions: meta.dimensions,
    safePaddingPx: { ...HTML_ARTBOARD_SAFE_PADDING },
    documentModel: {
      bands: ["header", "body", "footer"],
      editorSurface: "html_iframe",
      editorRoute: "/",
    },
    themeTokenNames: [...THEME_TOKEN_NAMES],
  };
}
