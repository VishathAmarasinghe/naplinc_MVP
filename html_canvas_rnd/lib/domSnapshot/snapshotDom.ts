import { normalizeBbox } from "@/lib/htmlLayoutEngine/waitForLayoutStable";
import type { CanvasPreset } from "@/lib/canvas/presets";
import { extractComputedStyles } from "./extractComputedStyles";
import { captureTextContent } from "./normalizeTextContent";
import type { TypographyStyles } from "./types";
import { inferNodeKind, isTextLikeKind } from "./inferNodeKind";
import type {
  DomSnapshot,
  DomSnapshotNode,
  DomSnapshotTreeNode,
} from "./types";

function getDataId(el: Element): string | null {
  const id = (el as HTMLElement).dataset.id?.trim();
  return id || null;
}

function findParentDataId(el: Element, canvasRoot: HTMLElement): string | null {
  let current = el.parentElement;
  while (current && current !== canvasRoot) {
    const id = getDataId(current);
    if (id) return id;
    current = current.parentElement;
  }
  return null;
}

function extractText(el: HTMLElement, kind: ReturnType<typeof inferNodeKind>): string | undefined {
  if (!isTextLikeKind(kind)) return undefined;
  const text = captureTextContent(el);
  if (text === undefined) return undefined;
  if (!text.replace(/\s/g, "").length) return undefined;
  return text;
}

function extractTypographyFromComputed(style: CSSStyleDeclaration): TypographyStyles {
  // Keep aligned with extractComputedStyles.ts (typography subset).
  // This is used for text runs where leaf elements may differ from the parent.
  const fontSizePx = parseFloat(style.fontSize) || 16;
  const lineHeightRaw = style.lineHeight;
  let lineHeightPx: number | null = null;
  if (lineHeightRaw && lineHeightRaw !== "normal") {
    const px = parseFloat(lineHeightRaw);
    if (Number.isFinite(px)) lineHeightPx = px;
  }
  return {
    fontFamily: style.fontFamily,
    fontSizePx,
    fontWeight: style.fontWeight,
    lineHeightPx,
    color: style.color,
    textAlign: style.textAlign,
    letterSpacing: style.letterSpacing,
    textTransform: style.textTransform,
  };
}

function extractTextRuns(el: HTMLElement): { text: string; typography: TypographyStyles }[] | undefined {
  const win = el.ownerDocument.defaultView;
  if (!win) return undefined;

  const runs: { text: string; typography: TypographyStyles }[] = [];

  const pushText = (text: string, styleEl: Element) => {
    const cleaned = text.replace(/\u00a0/g, " ");
    // Preserve spacing between styled segments (e.g. bold prefix + normal suffix).
    // If it's pure whitespace, keep a single space so words don't concatenate.
    const hasNonWs = cleaned.replace(/\s/g, "").length > 0;
    const normalized = hasNonWs ? cleaned : " ";
    const computed = win.getComputedStyle(styleEl as Element);
    runs.push({ text: normalized, typography: extractTypographyFromComputed(computed) });
  };

  const pushLineBreak = (styleEl: Element) => {
    const computed = win.getComputedStyle(styleEl as Element);
    const prev = runs[runs.length - 1];
    if (!prev) {
      runs.push({ text: "\n", typography: extractTypographyFromComputed(computed) });
      return;
    }
    // Avoid multiple sequential line breaks.
    if (prev.text.endsWith("\n")) return;
    runs.push({ text: "\n", typography: extractTypographyFromComputed(computed) });
  };

  const walk = (node: Node, currentStyleEl: Element) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.nodeValue ?? "", currentStyleEl);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const elem = node as Element;
    const tag = elem.tagName.toLowerCase();
    if (tag === "br") {
      pushLineBreak(currentStyleEl);
      return;
    }
    // If an inline subtree contains a block-level element (e.g. <span style="display:block">subtitle),
    // treat it as a line break boundary. This is class-name agnostic.
    const elemDisplay = win.getComputedStyle(elem).display?.toLowerCase() ?? "";
    if (elemDisplay === "block" && runs.length) {
      pushLineBreak(currentStyleEl);
    }
    // For element nodes, their own computed style applies to their descendant text.
    const nextStyleEl = elem;
    for (const child of Array.from(elem.childNodes)) {
      walk(child, nextStyleEl);
    }
  };

  walk(el, el);

  // Collapse adjacent runs with identical typography (reduces noise).
  const collapsed: typeof runs = [];
  for (const r of runs) {
    const prev = collapsed[collapsed.length - 1];
    if (
      prev &&
      prev.typography.fontFamily === r.typography.fontFamily &&
      prev.typography.fontSizePx === r.typography.fontSizePx &&
      prev.typography.fontWeight === r.typography.fontWeight &&
      prev.typography.lineHeightPx === r.typography.lineHeightPx &&
      prev.typography.color === r.typography.color &&
      prev.typography.textAlign === r.typography.textAlign &&
      prev.typography.letterSpacing === r.typography.letterSpacing &&
      prev.typography.textTransform === r.typography.textTransform
    ) {
      prev.text += r.text;
    } else {
      collapsed.push({ ...r, typography: { ...r.typography } });
    }
  }

  // Trim leading/trailing whitespace-only runs to avoid odd alignment.
  while (collapsed.length && !collapsed[0].text.replace(/\s/g, "").length) collapsed.shift();
  while (
    collapsed.length &&
    !collapsed[collapsed.length - 1].text.replace(/\s/g, "").length
  ) {
    collapsed.pop();
  }

  return collapsed.length ? collapsed : undefined;
}

function buildTree(
  rootId: string,
  nodesById: Map<string, DomSnapshotNode>
): DomSnapshotTreeNode {
  const node = nodesById.get(rootId);
  if (!node) {
    return { id: rootId, children: [] };
  }
  return {
    id: rootId,
    children: node.childrenIds.map((childId) => buildTree(childId, nodesById)),
  };
}

function resolveRootId(nodes: DomSnapshotNode[]): string {
  const withParent = nodes.find((n) => n.parentId === null);
  if (withParent) return withParent.id;
  return nodes[0]?.id ?? "root";
}

export type SnapshotDomInput = {
  canvasRoot: HTMLElement;
  preset: CanvasPreset;
  widthPx: number;
  heightPx: number;
  stabilizationMs?: number;
};

/**
 * Module 3 — DOM snapshot: geometry, content, computed styles, hierarchy.
 */
export function snapshotDom(input: SnapshotDomInput): DomSnapshot {
  const { canvasRoot, preset, widthPx, heightPx, stabilizationMs } = input;
  const elements = Array.from(canvasRoot.querySelectorAll("[data-id]"));

  const nodes: DomSnapshotNode[] = elements.map((el) => {
    const htmlEl = el as HTMLElement;
    const id = getDataId(htmlEl) ?? "";
    const dataType = htmlEl.dataset.type ?? null;
    const kind = inferNodeKind(htmlEl, dataType);
    const parentId = findParentDataId(htmlEl, canvasRoot);
    const textRuns = kind === "text" ? extractTextRuns(htmlEl) : undefined;

    return {
      id,
      tagName: htmlEl.tagName.toLowerCase(),
      type: dataType,
      kind,
      bbox: normalizeBbox(htmlEl, canvasRoot),
      parentId,
      childrenIds: [],
      text: extractText(htmlEl, kind),
      textRuns,
      computed: extractComputedStyles(htmlEl, dataType),
    };
  });

  const nodesById = new Map(nodes.map((n) => [n.id, n]));

  for (const node of nodes) {
    if (node.parentId && nodesById.has(node.parentId)) {
      nodesById.get(node.parentId)!.childrenIds.push(node.id);
    }
  }

  for (const node of nodes) {
    node.childrenIds.sort((a, b) => {
      const elA = canvasRoot.querySelector(`[data-id="${a}"]`);
      const elB = canvasRoot.querySelector(`[data-id="${b}"]`);
      if (!elA || !elB) return 0;
      const pos = elA.compareDocumentPosition(elB);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
  }

  const rootId = resolveRootId(nodes);
  const tree = buildTree(rootId, nodesById);

  return {
    schemaVersion: 1,
    preset,
    widthPx,
    heightPx,
    stabilizationMs,
    rootId,
    nodes,
    tree,
  };
}
