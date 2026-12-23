import type { FooterSlotKey, FooterSlotPayload } from "./types";

function parseHtmlRoot(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(
    `<div id="__artboard-root">${html}</div>`,
    "text/html"
  );
  const root = doc.getElementById("__artboard-root");
  if (!root) throw new Error("Failed to parse artboard HTML");
  return root;
}

export function extractFooterSlots(footerHtml: string): FooterSlotPayload {
  const root = parseHtmlRoot(footerHtml);
  const slots: FooterSlotPayload = {};

  root.querySelectorAll("[data-slot]").forEach((el) => {
    const key = el.getAttribute("data-slot");
    if (!key) return;
    slots[key as FooterSlotKey] = (el.textContent ?? "").trim();
  });

  return slots;
}

export function extractFooterHtml(html: string): string {
  const root = parseHtmlRoot(html);
  const footerEl =
    root.querySelector('[data-section="footer"]') ??
    root.querySelector("footer.ftr");
  return footerEl?.outerHTML.trim() ?? "";
}

export function mergeSlotsForTemplate(
  slots: FooterSlotPayload,
  required: FooterSlotKey[],
  optional: FooterSlotKey[],
  fallback: FooterSlotPayload
): FooterSlotPayload {
  const merged: FooterSlotPayload = { ...fallback, ...slots };
  for (const key of [...required, ...optional]) {
    if (!merged[key]?.trim() && fallback[key]?.trim()) {
      merged[key] = fallback[key];
    }
  }
  return merged;
}
