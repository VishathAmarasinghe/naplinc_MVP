import type { DesignDocument, DesignNode } from "./types";

function escHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function styleDecl(style: Record<string, string | number | null | undefined>): string {
  return Object.entries(style)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}:${String(v)}`)
    .join(";");
}

function runStyleToCssText(runStyle: Record<string, any> | undefined): Record<string, string | undefined> {
  if (!runStyle) return {};
  const out: Record<string, string | undefined> = {};
  // Only map known text fields; do not blindly append px to everything.
  if (runStyle.fontFamily != null) out.fontFamily = String(runStyle.fontFamily);
  if (runStyle.fontWeight != null) out.fontWeight = String(runStyle.fontWeight);
  if (runStyle.fontSize != null) out.fontSize = `${Number(runStyle.fontSize)}px`;
  if (runStyle.lineHeight != null) out.lineHeight = `${Number(runStyle.lineHeight)}px`;
  if (runStyle.letterSpacing != null) out.letterSpacing = String(runStyle.letterSpacing);
  if (runStyle.textTransform != null) out.textTransform = String(runStyle.textTransform);
  if (runStyle.color != null) out.color = String(runStyle.color);
  if (runStyle.textAlign != null) out.textAlign = String(runStyle.textAlign);
  return out;
}

function nodeLayoutCss(node: DesignNode): Record<string, string | number> {
  const { x, y, width, height } = node.layout;
  // DesignDocument layout is parent-relative. We generate nested DOM, so this works.
  return {
    position: "absolute",
    left: `${x}px`,
    top: `${y}px`,
    width: `${width}px`,
    height: `${height}px`,
    boxSizing: "border-box",
  };
}

function fillsCss(node: { fills?: Array<{ type: "solid"; color: string } | { type: "raw-background-image"; value: string }> }) {
  const fills = node.fills ?? [];
  if (!fills.length) return {};
  const layers = fills.map((f) => (f.type === "solid" ? f.color : f.value));
  return { background: layers.join(",") };
}

function clipCss(node: { clip?: { overflowHidden?: boolean; borderRadiusPx?: number } }) {
  if (!node.clip) return {};
  return {
    overflow: node.clip.overflowHidden ? "hidden" : undefined,
    borderRadius: node.clip.borderRadiusPx ? `${node.clip.borderRadiusPx}px` : undefined,
  };
}

function frameLayoutCss(node: Extract<DesignNode, { type: "frame" | "group" }>): Record<string, string | number | undefined> {
  if (node.layoutMode === "flex" && node.flex) {
    const { direction, wrap, justifyContent, alignItems, alignContent, gapPx, rowGapPx, columnGapPx } =
      node.flex;
    return {
      display: "flex",
      flexDirection: direction,
      flexWrap: wrap,
      justifyContent,
      alignItems,
      alignContent,
      gap: gapPx != null ? `${gapPx}px` : undefined,
      rowGap: rowGapPx != null ? `${rowGapPx}px` : undefined,
      columnGap: columnGapPx != null ? `${columnGapPx}px` : undefined,
    };
  }
  if (node.layoutMode === "grid" && node.grid) {
    const g = node.grid;
    return {
      display: "grid",
      gridTemplateColumns: g.templateColumns || undefined,
      gridTemplateRows: g.templateRows || undefined,
      gridAutoFlow: g.autoFlow || undefined,
      justifyItems: g.justifyItems || undefined,
      alignItems: g.alignItems || undefined,
      justifyContent: g.justifyContent || undefined,
      alignContent: g.alignContent || undefined,
      gap: g.gapPx != null ? `${g.gapPx}px` : undefined,
      rowGap: g.rowGapPx != null ? `${g.rowGapPx}px` : undefined,
      columnGap: g.columnGapPx != null ? `${g.columnGapPx}px` : undefined,
    };
  }
  return {};
}

function textCss(node: Extract<DesignNode, { type: "text" }>): Record<string, string | number | undefined> {
  const s = node.style;
  return {
    fontFamily: s.fontFamily,
    fontWeight: String(s.fontWeight),
    fontSize: `${s.fontSize}px`,
    lineHeight: s.lineHeight == null ? undefined : `${s.lineHeight}px`,
    letterSpacing: s.letterSpacing,
    textTransform: s.textTransform,
    color: s.color,
    textAlign: s.textAlign,
    background: s.background,
    borderRadius: s.borderRadius ? `${s.borderRadius}px` : undefined,
    padding: s.padding ? `${s.padding[0]}px ${s.padding[1]}px ${s.padding[2]}px ${s.padding[3]}px` : undefined,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    overflowWrap: "anywhere",
    margin: "0",
  };
}

function renderNode(node: DesignNode): string {
  if (node.type === "image") {
    const imgStyle = styleDecl({
      ...nodeLayoutCss(node),
      overflow: "hidden",
    });
    const objectFit = node.objectFit ?? "fill";
    return `<div data-id="${escHtml(node.id)}" style="${imgStyle}"><img alt="" draggable="false" src="${escHtml(
      node.src
    )}" style="width:100%;height:100%;object-fit:${escHtml(objectFit)}" /></div>`;
  }

  if (node.type === "text") {
    const boxStyle = styleDecl({
      ...nodeLayoutCss(node),
      ...fillsCss(node),
      ...clipCss(node),
      display: "flex",
      alignItems: "flex-start",
      justifyContent: node.style.textAlign === "center" ? "center" : node.style.textAlign === "right" ? "flex-end" : "flex-start",
    });
    const pStyle = styleDecl(textCss(node));

    const renderRuns = () => {
      if (!node.runs?.length) return escHtml(node.content ?? "");
      return node.runs
        .map((run) => {
          const spanStyle = styleDecl({
            ...textCss(node),
            ...runStyleToCssText(run.style as any),
          });
          // Convert \\n into <br> sequences while keeping style per run.
          const parts = run.text.split("\n").map((p) => escHtml(p));
          return `<span style="${spanStyle}">${parts.join("<br />")}</span>`;
        })
        .join("");
    };

    return `<div data-id="${escHtml(node.id)}" style="${boxStyle}"><p style="${pStyle}">${renderRuns()}</p></div>`;
  }

  // frame/group
  const frameStyle = styleDecl({
    ...nodeLayoutCss(node),
    ...fillsCss(node),
    ...clipCss(node),
    ...frameLayoutCss(node),
  });
  const children = node.children.map(renderNode).join("");
  return `<div data-id="${escHtml(node.id)}" style="${frameStyle}">${children}</div>`;
}

export function designDocumentToHtmlCss(doc: DesignDocument): { html: string; css: string } {
  // We rely on inline styles for determinism. CSS is kept for future extraction.
  const html = doc.nodes.map(renderNode).join("");
  const css = "";
  return { html, css };
}

