import type { LayoutAction } from "@/lib/agentsV2/reducePipelineEvent";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

/** `/` HTML iframe editor — title-only layout actions (no grid document). */
export function applyHtmlLayoutActions(actions: LayoutAction[]): void {
  const htmlStore = useHtmlCanvasSessionStore.getState();

  for (const action of actions) {
    if (action.type === "set_title") {
      htmlStore.applyComposedDocument({
        html: htmlStore.html,
        css: htmlStore.css,
        title: action.title,
      });
    } else if (action.type === "set_html_css") {
      htmlStore.applyComposedDocument({
        html: action.html,
        css: action.css,
      });
    }
  }
}
