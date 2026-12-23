import { escapeHtml } from "./escapeHtml";

const REPEAT_BLOCK = /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g;
const ITEM_SLOT = /\{\{(@\w+|\w+)\}\}/g;

export function expandRepeatBlocks(
  htmlTemplate: string,
  slots: Record<string, string | unknown>
): string {
  return htmlTemplate.replace(REPEAT_BLOCK, (_match, key: string, fragment: string) => {
    const items = slots[key];
    if (!Array.isArray(items) || items.length === 0) return "";

    return items
      .map((item, index) => {
        const record = item as Record<string, string>;
        return fragment.replace(ITEM_SLOT, (_slotMatch, slotKey: string) => {
          if (slotKey === "@index") return String(index + 1);
          if (slotKey === "@index0") return String(index);
          const value = record[slotKey];
          if (value === undefined || value === null) return "";
          return escapeHtml(String(value));
        });
      })
      .join("");
  });
}
