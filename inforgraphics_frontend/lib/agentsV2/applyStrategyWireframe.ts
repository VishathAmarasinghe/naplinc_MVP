import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

/** Apply strategy-phase wireframe fragment to the HTML canvas iframe. */
export function applyStrategyWireframeDocument(input: {
  html: string;
  css: string;
  title?: string;
}): void {
  const store = useHtmlCanvasSessionStore.getState();
  store.applyComposedDocument({
    html: input.html,
    css: input.css,
    title: input.title ?? store.title,
  });
}
