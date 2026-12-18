import type { ContentBox } from "@/types/layoutDocument";

export function insetContentBox(box: ContentBox, paddingPx: number): ContentBox {
  const pad = Math.max(0, paddingPx);
  const maxPadX = box.width / 2 - 1;
  const maxPadY = box.height / 2 - 1;
  const px = Math.min(pad, maxPadX);
  const py = Math.min(pad, maxPadY);

  return {
    x: box.x + px,
    y: box.y + py,
    width: Math.max(1, box.width - px * 2),
    height: Math.max(1, box.height - py * 2),
  };
}
