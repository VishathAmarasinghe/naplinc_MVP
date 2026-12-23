import type { CanvasPreset } from "@/types/infographic";
import {
  extractFooterHtml,
  extractFooterSlots,
  mergeSlotsForTemplate,
} from "./artboardDocument";
import { mergeIntoArtboard } from "./mergeIntoArtboard";
import { renderFooterTemplate } from "./renderFooterTemplate";
import {
  loadFooterTemplateBundle,
  loadSharedFooterCss,
} from "./loadFooterTemplate";
import { getSampleSlotsForTemplate } from "./sampleSlots";
import type { FooterSlotPayload } from "./types";

export type ComposeFooterDocumentInput = {
  templateId: string;
  preset: CanvasPreset;
  slots?: FooterSlotPayload;
  bodyHtml?: string;
  bodyCss?: string;
  sourceHtml?: string;
  preserveBody?: boolean;
};

export type ComposedFooterDocument = {
  html: string;
  css: string;
  bodyHtml: string;
  bodyCss: string;
  templateCss: string;
  templateId: string;
  slots: FooterSlotPayload;
};

export async function composeFooterDocument(
  input: ComposeFooterDocumentInput
): Promise<ComposedFooterDocument> {
  const bundle = await loadFooterTemplateBundle(input.templateId);
  const sharedCss = await loadSharedFooterCss();

  const fallbackSlots = getSampleSlotsForTemplate(
    input.templateId,
    bundle.manifest.slots.required,
    bundle.manifest.slots.optional
  );

  let bodyHtml = input.bodyHtml?.trim() ?? "";
  let slots = input.slots ?? {};

  if (input.sourceHtml) {
    if (input.preserveBody !== false && !bodyHtml) {
      const root = new DOMParser().parseFromString(
        `<div id="__root">${input.sourceHtml}</div>`,
        "text/html"
      );
      const bodyEl =
        root.querySelector('[data-section="body"]') ??
        root.querySelector(".ftr-body-seam") ??
        root.querySelector(".hdr-body-seam");
      bodyHtml = bodyEl?.innerHTML.trim() ?? bodyHtml;
    }

    if (!input.slots) {
      const footerHtml = extractFooterHtml(input.sourceHtml);
      if (footerHtml) {
        slots = { ...slots, ...extractFooterSlots(footerHtml) };
      }
    }
  }

  const mergedSlots = mergeSlotsForTemplate(
    slots,
    bundle.manifest.slots.required,
    bundle.manifest.slots.optional,
    fallbackSlots
  );

  const rendered = renderFooterTemplate(
    bundle.manifest,
    bundle.html,
    mergedSlots
  );

  const merged = mergeIntoArtboard({
    footerHtml: rendered.html,
    templateCss: bundle.css,
    sharedCss,
    preset: input.preset,
    bodyHtml,
    includeBodyPlaceholder: !bodyHtml,
  });

  const bodyCss = input.bodyCss?.trim() ?? "";
  const css = bodyCss ? `${merged.css}\n\n/* Document body */\n${bodyCss}` : merged.css;

  return {
    html: merged.html,
    css,
    bodyHtml,
    bodyCss,
    templateCss: bundle.css,
    templateId: input.templateId,
    slots: mergedSlots,
  };
}
