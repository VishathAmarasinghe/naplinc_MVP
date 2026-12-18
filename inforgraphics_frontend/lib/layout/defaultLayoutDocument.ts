import type { CanvasPreset, LayoutDocument } from "@/types/layoutDocument";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";

export function createDefaultLayoutDocument(
  preset: CanvasPreset = "linkedin_1_1"
): LayoutDocument {
  const { widthPx, heightPx } = CANVAS_DISPLAY[preset];

  return {
    schemaVersion: 1,
    meta: {
      title: "Untitled infographic",
      canvasPreset: preset,
    },
    canvas: {
      widthPx,
      heightPx,
      safeArea: { top: 20, right: 20, bottom: 20, left: 20 },
      grid: { columns: 12, rows: 24, gutter: 24 },
    },
    root: {
      id: "root",
      type: "stack",
      subgrid: { columns: 12, rows: 24 },
      children: [
        {
          id: "hero",
          type: "section",
          sectionKey: "hero",
          grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 12 },
          subgrid: { columns: 12, rows: 12 },
          children: [
            {
              id: "hero-title",
              type: "component",
              grid: { colStart: 1, colSpan: 12, rowStart: 2, rowSpan: 4 },
              component: {
                kind: "text",
                role: "title",
                content: "Your infographic title",
                typography: {
                  variant: "title",
                  textAlign: "center",
                  fontWeight: 700,
                },
              },
            },
            {
              id: "hero-subtitle",
              type: "component",
              grid: { colStart: 2, colSpan: 10, rowStart: 6, rowSpan: 3 },
              component: {
                kind: "text",
                role: "subtitle",
                content: "Subtitle stays inside the safe area margins",
                typography: {
                  variant: "subtitle",
                  textAlign: "center",
                },
              },
            },
          ],
        },
      ],
    },
  };
}
