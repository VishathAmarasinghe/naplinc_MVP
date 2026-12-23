import type {
  FooterSlotPayload,
  FooterTemplateManifest,
  RenderFooterResult,
} from "./types";
import { validateSlots } from "./validateSlots";

const SLOT_PATTERN = /\{\{(\w+)\}\}/g;

export function renderFooterTemplate(
  manifest: FooterTemplateManifest,
  htmlTemplate: string,
  slots: FooterSlotPayload
): RenderFooterResult {
  const validation = validateSlots(manifest, slots);

  const html = htmlTemplate.replace(SLOT_PATTERN, (_match, key: string) => {
    const value = slots[key as keyof FooterSlotPayload];
    if (value === undefined || value === null) {
      if (key === "ctaUrl" || key === "linkUrl") return "#";
      return "";
    }
    return escapeHtml(String(value));
  });

  return { html, validation };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
