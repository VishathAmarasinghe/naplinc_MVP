import {
  extractArtboardParts,
  extractHeaderSlots,
} from "@/lib/templates/headers/artboardDocument";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { ApplyPostDesignInput } from "@/types/postDesign";
import { applyContentPlanDesign } from "./applyContentPlanDesign";

/**
 * Apply a composed iframe document + PostDesignSpec metadata to the `/` HTML canvas editor.
 */
export async function applyPostDesign(input: ApplyPostDesignInput): Promise<void> {
  const { document, postDesign, contentPlan } = input;
  const plan = contentPlan;
  const preset = postDesign.preset ?? plan?.canvasPreset ?? "linkedin_1_1";

  if (plan) {
    await applyContentPlanDesign(plan);
  }

  const parts = extractArtboardParts(document.html);
  const headerSlots =
    Object.keys(postDesign.header.slots).length > 0
      ? postDesign.header.slots
      : parts.headerHtml
        ? extractHeaderSlots(parts.headerHtml)
        : {};

  const bodyHtml = postDesign.body.html.trim() || parts.bodyHtml;
  const bodyCss = postDesign.body.css.trim();

  useHtmlCanvasSessionStore.getState().applyComposedDocument({
    html: document.html,
    css: document.css,
    preset,
    title: plan?.title ?? "Infographic",
    headerTemplateId: postDesign.header.templateId,
    headerSlots,
    footerTemplateId: postDesign.footer.templateId,
    bodyHtml,
    bodyCss,
  });
}
