import type { HeaderSlotKey, HeaderSlotPayload } from "./types";

export type ArtboardParts = {
  headerHtml: string;
  bodyHtml: string;
  isTemplateArtboard: boolean;
};

function parseHtmlRoot(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(
    `<div id="__artboard-root">${html}</div>`,
    "text/html"
  );
  const root = doc.getElementById("__artboard-root");
  if (!root) {
    throw new Error("Failed to parse artboard HTML");
  }
  return root;
}

/** Reads semantic slot text from rendered header markup. */
export function extractHeaderSlots(headerHtml: string): HeaderSlotPayload {
  const root = parseHtmlRoot(headerHtml);
  const slots: HeaderSlotPayload = {};

  root.querySelectorAll("[data-slot]").forEach((el) => {
    const key = el.getAttribute("data-slot");
    if (!key) return;
    slots[key as HeaderSlotKey] = (el.textContent ?? "").trim();
  });

  return slots;
}

/** Splits composed artboard markup into header and body regions. */
export function extractArtboardParts(html: string): ArtboardParts {
  const root = parseHtmlRoot(html);
  const artboard =
    root.querySelector(".hdr-artboard") ??
    root.querySelector(".artboard") ??
    root;

  const headerEl =
    artboard.querySelector('[data-section="header"]') ??
    artboard.querySelector("header.hdr");

  const bodyEl =
    artboard.querySelector('[data-section="body"]') ??
    artboard.querySelector(".hdr-body-seam");

  if (headerEl || bodyEl) {
    return {
      headerHtml: headerEl?.outerHTML.trim() ?? "",
      bodyHtml: bodyEl?.innerHTML.trim() ?? "",
      isTemplateArtboard: Boolean(artboard.classList.contains("hdr-artboard")),
    };
  }

  return {
    headerHtml: "",
    bodyHtml: extractLegacyBodyHtml(html),
    isTemplateArtboard: false,
  };
}

/**
 * Legacy fixtures use `.top` as the hand-authored header; remaining layout
 * children become body content for template composition.
 */
export function extractLegacyBodyHtml(html: string): string {
  const root = parseHtmlRoot(html);
  const layout =
    root.querySelector(".layout") ??
    root.querySelector(".artboard") ??
    root;

  if (!layout) return html.trim();

  const doc = layout.ownerDocument;
  const fragment = doc.createElement("div");

  for (const child of Array.from(layout.children)) {
    if (child.classList.contains("top")) continue;
    fragment.appendChild(child.cloneNode(true));
  }

  const body = fragment.innerHTML.trim();
  return body || html.trim();
}

/** Maps overlapping slot keys when swapping between header templates. */
export function mergeSlotsForTemplate(
  current: HeaderSlotPayload,
  required: HeaderSlotKey[],
  optional: HeaderSlotKey[],
  fallback: HeaderSlotPayload
): HeaderSlotPayload {
  const keys = [...required, ...optional];
  const merged: HeaderSlotPayload = { ...fallback, ...current };

  for (const key of keys) {
    if (!merged[key]?.trim()) {
      merged[key] = fallback[key] ?? current[key] ?? "";
    }
  }

  return merged;
}
