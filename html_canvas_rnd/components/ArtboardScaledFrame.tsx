"use client";

import type { ReactNode } from "react";

type ArtboardScaledFrameProps = {
  designWidth: number;
  designHeight: number;
  displayW: number;
  displayH: number;
  scale: number;
  className?: string;
  children: ReactNode;
};

/**
 * Clips a design-space artboard scaled to fit the preview viewport.
 * Apply scale on this wrapper — not on iframe/replaced elements directly.
 */
export function ArtboardScaledFrame({
  designWidth,
  designHeight,
  displayW,
  displayH,
  scale,
  className = "",
  children,
}: ArtboardScaledFrameProps) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden ${className}`}
      style={{ width: displayW, height: displayH }}
    >
      <div
        style={{
          width: designWidth,
          height: designHeight,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        {children}
      </div>
    </div>
  );
}
