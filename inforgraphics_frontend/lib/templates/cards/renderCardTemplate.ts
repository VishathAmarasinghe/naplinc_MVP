import type {
  CardSlotPayload,
  CardTemplateManifest,
  RenderCardResult,
} from "./types";
import { expandRepeatBlocks } from "../shared/expandRepeatBlocks";
import { renderFlatSlots } from "../shared/renderFlatSlots";
import { validateCardSlots } from "./validateCardSlots";

export function renderCardTemplate(
  manifest: CardTemplateManifest,
  htmlTemplate: string,
  slots: CardSlotPayload
): RenderCardResult {
  const validation = validateCardSlots(manifest, slots);

  const withRepeats = expandRepeatBlocks(htmlTemplate, slots);
  const html = renderFlatSlots(withRepeats, slots);

  return { html, validation };
}
