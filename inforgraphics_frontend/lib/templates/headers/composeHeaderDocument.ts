import type { CanvasPreset } from "@/types/infographic";
import {
  extractArtboardParts,
  extractHeaderSlots,
  extractLegacyBodyHtml,
  mergeSlotsForTemplate,
} from "./artboardDocument";
import { mergeIntoArtboard } from "./mergeIntoArtboard";
import { renderHeaderTemplate } from "./renderHeaderTemplate";
import {
  loadHeaderTemplateBundle,
  loadSharedHeaderCss,
} from "./loadHeaderTemplate";
import { getSampleSlotsForTemplate } from "./sampleSlots";
import type { HeaderSlotPayload } from "./types";

export type ComposeHeaderDocumentInput = {
  templateId: string;
  preset: CanvasPreset;
  slots?: HeaderSlotPayload;
  bodyHtml?: string;
  bodyCss?: string;
  /** Current canvas html — used to extract body/slots when swapping. */
  sourceHtml?: string;
  preserveBody?: boolean;
};

export type ComposedHeaderDocument = {
  html: string;
  css: string;
  bodyHtml: string;
  bodyCss: string;
  templateCss: string;
  templateId: string;
  slots: HeaderSlotPayload;
};

export async function composeHeaderDocument(
  input: ComposeHeaderDocumentInput
): Promise<ComposedHeaderDocument> {
  const bundle = await loadHeaderTemplateBundle(input.templateId);
  const sharedCss = await loadSharedHeaderCss();

  const fallbackSlots = getSampleSlotsForTemplate(
    input.templateId,
    bundle.manifest.slots.required,
    bundle.manifest.slots.optional
  );

  let bodyHtml = input.bodyHtml?.trim() ?? "";
  let slots = input.slots ?? {};

  if (input.sourceHtml) {
    const parts = extractArtboardParts(input.sourceHtml);

    if (input.preserveBody !== false) {
      bodyHtml = bodyHtml || parts.bodyHtml;
    }

    if (!input.slots && parts.headerHtml) {
      slots = {
        ...slots,
        ...extractHeaderSlots(parts.headerHtml),
      };
    }

    if (!bodyHtml && !parts.isTemplateArtboard) {
      bodyHtml = extractLegacyBodyHtml(input.sourceHtml);
    }
  }

  const mergedSlots = mergeSlotsForTemplate(
    slots,
    bundle.manifest.slots.required,
    bundle.manifest.slots.optional,
    fallbackSlots
  );

  const rendered = renderHeaderTemplate(
    bundle.manifest,
    bundle.html,
    mergedSlots
  );

  const merged = mergeIntoArtboard({
    headerHtml: rendered.html,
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
