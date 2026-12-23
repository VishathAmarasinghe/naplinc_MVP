import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { CanvasPreset } from "@/types/layoutDocument";

/** Apply Agent 2 design output (single HTML + CSS) to the canvas. */
export function applyDesignDocument(input: {
  html: string;
  css: string;
  title?: string;
  preset?: CanvasPreset;
}): void {
  const store = useHtmlCanvasSessionStore.getState();
  store.applyComposedDocument({
    html: input.html,
    css: input.css,
    title: input.title ?? store.title,
    preset: input.preset ?? store.preset,
    bodyHtml: input.html,
    bodyCss: input.css,
  });
}
