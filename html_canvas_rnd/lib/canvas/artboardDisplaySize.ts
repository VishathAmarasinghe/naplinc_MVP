export type ArtboardPreviewSize = {
  displayW: number;
  displayH: number;
  /** Maps design px → screen px */
  scale: number;
};

/**
 * Fit artboard into available width while preserving aspect ratio.
 */
export function computeArtboardPreviewSize(
  containerWidth: number,
  designWidth: number,
  designHeight: number,
  maxDisplayWidth = 520
): ArtboardPreviewSize {
  const targetW =
    containerWidth > 0
      ? Math.min(maxDisplayWidth, Math.floor(containerWidth))
      : maxDisplayWidth;

  const scale = Math.min(1, targetW / designWidth);
  const displayW = Math.round(designWidth * scale);
  const displayH = Math.round(designHeight * scale);

  return { displayW, displayH, scale };
}
