import type { CanvasPreset } from "@/types/infographic";

export type LinkedInPostType = {
  preset: CanvasPreset;
  label: string;
  description: string;
  dimensions: string;
  aspect: string;
};

export const LINKEDIN_POST_TYPES: LinkedInPostType[] = [
  {
    preset: "linkedin_1_1",
    label: "Square post",
    description: "Document carousel, single image, or square feed creative",
    dimensions: "1080 × 1080",
    aspect: "1 / 1",
  },
  {
    preset: "linkedin_4_5",
    label: "Portrait post",
    description: "Vertical feed infographic or mobile-first layout",
    dimensions: "1080 × 1350",
    aspect: "4 / 5",
  },
];

/** @deprecated Use LINKEDIN_POST_TYPES */
export const CANVAS_PRESET_OPTIONS = LINKEDIN_POST_TYPES.map((t) => ({
  value: t.preset,
  label: t.label,
  aspect: t.aspect,
}));

export const CANVAS_DISPLAY: Record<
  CanvasPreset,
  { widthPx: number; heightPx: number }
> = {
  linkedin_1_1: { widthPx: 1080, heightPx: 1080 },
  linkedin_4_5: { widthPx: 1080, heightPx: 1350 },
};

/**
 * Fallback preview width when the workspace has not been measured yet.
 * Runtime size comes from `useArtboardDisplaySize` (viewport fit).
 */
export const ARTBOARD_BASE_WIDTH = 640;
