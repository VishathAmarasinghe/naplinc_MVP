"use client";

import type { CompiledLayout } from "@/types/infographic";
import { cn } from "@/lib/utils";

type LayoutPreviewProps = {
  layout: CompiledLayout | null;
};

export function LayoutPreview({ layout }: LayoutPreviewProps) {
  if (!layout) {
    return (
      <div className="infographic-text-muted flex h-full items-center justify-center p-6 text-center text-sm">
        Generate a content plan to preview layout
      </div>
    );
  }

  const w = layout.widthPx;
  const h = layout.heightPx;

  return (
    <div className="relative h-full w-full">
      {layout.nodes.map((node) => {
        const isContainer = node.kind === "container";
        const text = node.renderPayload?.text;
        const role = node.renderPayload?.role;
        const fontSize =
          typeof node.styles.fontSize === "number" ? node.styles.fontSize : 12;
        const fontWeight = node.styles.fontWeight ?? 400;
        const isMuted = role === "stat_label" || role === "body";

        if (isContainer) {
          return (
            <div
              key={node.id}
              className="infographic-section-container absolute z-0"
              style={{
                left: `${(node.bbox.x / w) * 100}%`,
                top: `${(node.bbox.y / h) * 100}%`,
                width: `${(node.bbox.width / w) * 100}%`,
                height: `${(node.bbox.height / h) * 100}%`,
              }}
            />
          );
        }

        return (
          <div
            key={node.id}
            className="absolute z-10 overflow-hidden"
            style={{
              left: `${(node.bbox.x / w) * 100}%`,
              top: `${(node.bbox.y / h) * 100}%`,
              width: `${(node.bbox.width / w) * 100}%`,
              height: `${(node.bbox.height / h) * 100}%`,
            }}
          >
            {text && (
              <p
                className={cn(
                  "p-1 leading-tight text-slate-900",
                  isMuted ? "infographic-text-muted text-slate-600" : "infographic-text"
                )}
                style={{
                  fontSize: `${fontSize}px`,
                  fontWeight: fontWeight as number,
                }}
              >
                {text}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
