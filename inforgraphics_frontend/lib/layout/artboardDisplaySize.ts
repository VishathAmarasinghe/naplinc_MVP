export type ArtboardDisplaySize = {
  width: number;
  height: number;
  /** Maps design-space px (e.g. 1080) to screen px for the preview */
  displayScale: number;
};

type ComputeArtboardDisplayOptions = {
  /** Total horizontal + vertical inset inside the workspace (px) */
  padding?: number;
  /** Fraction of available space to use (0–1) */
  fillRatio?: number;
  minWidth?: number;
};

/**
 * Fit the artboard inside the editor workspace while preserving design aspect ratio.
 */
export function computeArtboardDisplaySize(
  containerWidth: number,
  containerHeight: number,
  designWidth: number,
  designHeight: number,
  options: ComputeArtboardDisplayOptions = {}
): ArtboardDisplaySize {
  const padding = options.padding ?? 48;
  const fillRatio = options.fillRatio ?? 0.94;
  const minWidth = options.minWidth ?? 280;

  const aspect = designWidth / designHeight;

  if (containerWidth <= 0 || containerHeight <= 0) {
    const width = 640;
    const height = Math.round(width / aspect);
    return {
      width,
      height,
      displayScale: width / designWidth,
    };
  }

  const availW = Math.max(0, containerWidth - padding) * fillRatio;
  const availH = Math.max(0, containerHeight - padding) * fillRatio;

  let width = availW;
  let height = width / aspect;

  if (height > availH) {
    height = availH;
    width = height * aspect;
  }

  width = Math.max(minWidth, Math.floor(width));
  height = Math.floor(width / aspect);

  return {
    width,
    height,
    displayScale: width / designWidth,
  };
}
