import type { CanvasPreset } from "./canvas";

/** Canvas frame passed to agents for HTML iframe editor (`/`). */
export type AgentCanvasContext = {
  preset: CanvasPreset;
  widthPx: number;
  heightPx: number;
  aspectRatio: string;
  label: string;
  dimensions: string;
  safePaddingPx: {
    top: number;
    horizontal: number;
    bottom: number;
  };
  documentModel: {
    bands: ["header", "body", "footer"];
    editorSurface: "html_iframe";
    editorRoute: "/";
  };
  themeTokenNames: string[];
};
