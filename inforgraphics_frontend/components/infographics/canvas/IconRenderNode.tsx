"use client";

import { buildIconSvgUrl } from "@/lib/icons/iconServer";
import type { IconRenderStyles } from "@/types/iconStyles";

type IconRenderNodeProps = {
  zIndex: number;
  styles: IconRenderStyles;
  designSizePx: number;
  bboxPercent: {
    left: string;
    top: string;
    width: string;
    height: string;
  };
};

export function IconRenderNode({
  zIndex,
  styles,
  designSizePx,
  bboxPercent,
}: IconRenderNodeProps) {
  const size = Math.max(16, Math.round(Math.min(designSizePx * 0.72, designSizePx)));
  const src = buildIconSvgUrl(styles.prefix, styles.name, styles.color, size);

  return (
    <div
      className="pointer-events-none absolute flex items-center justify-center overflow-hidden"
      style={{
        zIndex,
        left: bboxPercent.left,
        top: bboxPercent.top,
        width: bboxPercent.width,
        height: bboxPercent.height,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`${styles.prefix}:${styles.name}`}
        width={size}
        height={size}
        className="h-auto w-auto max-h-full max-w-full object-contain"
        draggable={false}
      />
    </div>
  );
}
