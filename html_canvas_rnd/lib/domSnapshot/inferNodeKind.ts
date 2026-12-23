import type { DomSnapshotNodeKind } from "./types";

const TEXT_TAGS = new Set([
  "p",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "label",
  "a",
  "strong",
  "em",
  "small",
]);

export function inferNodeKind(
  el: HTMLElement,
  dataType: string | null
): DomSnapshotNodeKind {
  if (dataType === "text") return "text";
  if (dataType === "image") return "image";
  if (dataType === "container") return "container";

  const tag = el.tagName.toLowerCase();
  if (tag === "img") return "image";
  if (TEXT_TAGS.has(tag)) return "text";
  if (tag === "div" || tag === "section" || tag === "article") return "container";

  return "unknown";
}

export function isTextLikeKind(kind: DomSnapshotNodeKind): boolean {
  return kind === "text";
}
