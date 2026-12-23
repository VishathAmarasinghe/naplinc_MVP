import { escapeHtml } from "./escapeHtml";

const SLOT_PATTERN = /\{\{(\w+)\}\}/g;

export function renderFlatSlots(
  htmlTemplate: string,
  slots: Record<string, string | unknown>
): string {
  return htmlTemplate.replace(SLOT_PATTERN, (_match, key: string) => {
    const value = slots[key];
    if (value === undefined || value === null || Array.isArray(value)) return "";
    return escapeHtml(String(value));
  });
}
