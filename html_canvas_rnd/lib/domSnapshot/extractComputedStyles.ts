import {
  hasVisibleBackground,
  hasVisibleBoxShadow,
  maxBorderRadiusPx,
  parseLineHeightPx,
  parsePx,
} from "./parseCssValues";
import type {
  BoxVisualStyles,
  DomComputedStyles,
  ImageStyles,
  TypographyStyles,
} from "./types";
import { inferNodeKind, isTextLikeKind } from "./inferNodeKind";

function parsePxTracks(template: string): number[] | undefined {
  const tokens = template
    .split(/\s+/g)
    .map((t) => t.trim())
    .filter(Boolean);
  const px: number[] = [];
  for (const token of tokens) {
    // Only accept simple computed tracks like "38px". Ignore minmax(), fit-content(), etc.
    const n = parsePx(token);
    if (n != null) px.push(n);
  }
  return px.length ? px : undefined;
}

function extractLayout(style: CSSStyleDeclaration): DomComputedStyles {
  const display = style.display;
  const gapPx = parsePx((style as any).gap ?? "") ?? null;
  const rowGapPx = parsePx(style.rowGap ?? "") ?? null;
  const columnGapPx = parsePx(style.columnGap ?? "") ?? null;

  const layout: DomComputedStyles["layout"] = {
    display,
  };

  const displayLower = (display ?? "").toLowerCase();
  if (displayLower === "flex" || displayLower === "inline-flex") {
    layout.flex = {
      direction: (style.flexDirection ?? "").toString(),
      wrap: (style.flexWrap ?? "").toString(),
      justifyContent: (style.justifyContent ?? "").toString(),
      alignItems: (style.alignItems ?? "").toString(),
      alignContent: (style.alignContent ?? "").toString(),
      rowGapPx,
      columnGapPx,
      gapPx,
    };
  }

  if (displayLower === "grid" || displayLower === "inline-grid") {
    const templateColumns = (style.gridTemplateColumns ?? "").toString();
    const templateRows = (style.gridTemplateRows ?? "").toString();
    layout.grid = {
      templateColumns,
      templateRows,
      autoFlow: (style.gridAutoFlow ?? "").toString(),
      justifyItems: (style.justifyItems ?? "").toString(),
      alignItems: (style.alignItems ?? "").toString(),
      justifyContent: (style.justifyContent ?? "").toString(),
      alignContent: (style.alignContent ?? "").toString(),
      rowGapPx,
      columnGapPx,
      gapPx,
      templateColumnTracksPx: parsePxTracks(templateColumns),
      templateRowTracksPx: parsePxTracks(templateRows),
    };
  }

  return {
    position: style.position,
    display,
    zIndex: style.zIndex,
    overflow: style.overflow,
    overflowX: style.overflowX,
    overflowY: style.overflowY,
    transform: style.transform,
    layout,
  };
}

function extractTypography(style: CSSStyleDeclaration): TypographyStyles {
  const fontSizePx = parsePx(style.fontSize) ?? 16;
  return {
    fontFamily: style.fontFamily,
    fontSizePx,
    fontWeight: style.fontWeight,
    lineHeightPx: parseLineHeightPx(style.lineHeight, fontSizePx),
    color: style.color,
    textAlign: style.textAlign,
    letterSpacing: style.letterSpacing,
    textTransform: style.textTransform,
  };
}

function extractBoxVisual(style: CSSStyleDeclaration): BoxVisualStyles {
  const borderWidthPx = Math.max(
    parsePx(style.borderTopWidth) ?? 0,
    parsePx(style.borderRightWidth) ?? 0,
    parsePx(style.borderBottomWidth) ?? 0,
    parsePx(style.borderLeftWidth) ?? 0
  );

  const backgroundImage =
    style.backgroundImage && style.backgroundImage !== "none"
      ? style.backgroundImage
      : null;

  return {
    backgroundColor: style.backgroundColor,
    backgroundImage,
    paddingTopPx: parsePx(style.paddingTop) ?? 0,
    paddingRightPx: parsePx(style.paddingRight) ?? 0,
    paddingBottomPx: parsePx(style.paddingBottom) ?? 0,
    paddingLeftPx: parsePx(style.paddingLeft) ?? 0,
    borderRadiusPx: maxBorderRadiusPx(style),
    borderTopLeftRadiusPx: parsePx(style.borderTopLeftRadius) ?? 0,
    borderTopRightRadiusPx: parsePx(style.borderTopRightRadius) ?? 0,
    borderBottomRightRadiusPx: parsePx(style.borderBottomRightRadius) ?? 0,
    borderBottomLeftRadiusPx: parsePx(style.borderBottomLeftRadius) ?? 0,
    boxShadow: hasVisibleBoxShadow(style.boxShadow) ? style.boxShadow : null,
    borderWidthPx,
    borderColor: style.borderColor,
    borderStyle: style.borderStyle,
  };
}

function extractImage(el: HTMLImageElement, style: CSSStyleDeclaration): ImageStyles {
  return {
    src: el.currentSrc || el.src || "",
    objectFit: style.objectFit || "fill",
  };
}

function shouldIncludeBoxStyles(
  style: CSSStyleDeclaration,
  kind: ReturnType<typeof inferNodeKind>
): boolean {
  if (kind === "image") return false;
  if (hasVisibleBackground(style)) return true;
  if (
    style.backgroundImage &&
    style.backgroundImage !== "none" &&
    !style.backgroundImage.includes("none")
  ) {
    return true;
  }
  if (maxBorderRadiusPx(style) > 0) return true;
  if (hasVisibleBoxShadow(style.boxShadow)) return true;
  const borderW = parsePx(style.borderTopWidth) ?? 0;
  if (borderW > 0) return true;
  return kind === "container";
}

export function extractComputedStyles(
  el: HTMLElement,
  dataType: string | null
): DomComputedStyles {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (!style) {
    return extractLayout({} as CSSStyleDeclaration);
  }

  const kind = inferNodeKind(el, dataType);
  const result = extractLayout(style);

  if (isTextLikeKind(kind)) {
    result.typography = extractTypography(style);
    if (
      hasVisibleBackground(style) ||
      maxBorderRadiusPx(style) > 0 ||
      (parsePx(style.paddingTop) ?? 0) > 0
    ) {
      result.box = extractBoxVisual(style);
    }
  }

  if (kind === "image" && el instanceof HTMLImageElement) {
    result.image = extractImage(el, style);
  }

  if (!isTextLikeKind(kind) && shouldIncludeBoxStyles(style, kind)) {
    result.box = extractBoxVisual(style);
  }

  return result;
}
