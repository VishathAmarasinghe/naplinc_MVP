import type { CanvasConfig, ContentBox } from "@/types/layoutDocument";

export function getContentBox(canvas: CanvasConfig): ContentBox {
  const { widthPx, heightPx, safeArea } = canvas;
  return {
    x: safeArea.left,
    y: safeArea.top,
    width: widthPx - safeArea.left - safeArea.right,
    height: heightPx - safeArea.top - safeArea.bottom,
  };
}

export function contentBoxToPercent(
  box: ContentBox,
  canvasWidth: number,
  canvasHeight: number
) {
  return {
    left: (box.x / canvasWidth) * 100,
    top: (box.y / canvasHeight) * 100,
    width: (box.width / canvasWidth) * 100,
    height: (box.height / canvasHeight) * 100,
  };
}
