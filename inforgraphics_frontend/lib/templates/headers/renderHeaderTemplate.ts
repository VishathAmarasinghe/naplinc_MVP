import type {
  HeaderSlotPayload,
  HeaderTemplateManifest,
  RenderHeaderResult,
} from "./types";
import { validateSlots } from "./validateSlots";

const SLOT_PATTERN = /\{\{(\w+)\}\}/g;

export function renderHeaderTemplate(
  manifest: HeaderTemplateManifest,
  htmlTemplate: string,
  slots: HeaderSlotPayload
): RenderHeaderResult {
  const validation = validateSlots(manifest, slots);

  const html = htmlTemplate.replace(SLOT_PATTERN, (_match, key: string) => {
    const value = slots[key as keyof HeaderSlotPayload];
    if (value === undefined || value === null) return "";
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
