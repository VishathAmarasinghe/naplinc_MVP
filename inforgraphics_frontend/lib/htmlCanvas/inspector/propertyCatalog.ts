import type { ElementKind } from "./types";

export type PropertyGroup =
  | "typography"
  | "fill"
  | "stroke"
  | "appearance"
  | "layout"
  | "advanced";

export type PropertyDef = {
  key: string;
  css: string;
  inherited: boolean;
  group: PropertyGroup;
};

export const TEXT_PROPERTY_CATALOG: PropertyDef[] = [
  { key: "color", css: "color", inherited: true, group: "fill" },
  { key: "fontFamily", css: "font-family", inherited: true, group: "typography" },
  { key: "fontSize", css: "font-size", inherited: true, group: "typography" },
  { key: "fontWeight", css: "font-weight", inherited: true, group: "typography" },
  { key: "fontStyle", css: "font-style", inherited: true, group: "typography" },
  { key: "lineHeight", css: "line-height", inherited: true, group: "typography" },
  { key: "letterSpacing", css: "letter-spacing", inherited: true, group: "typography" },
  { key: "textAlign", css: "text-align", inherited: true, group: "typography" },
  { key: "textDecorationLine", css: "text-decoration-line", inherited: false, group: "typography" },
  { key: "textTransform", css: "text-transform", inherited: false, group: "advanced" },
  { key: "backgroundColor", css: "background-color", inherited: false, group: "fill" },
  { key: "highlightColor", css: "highlight-color", inherited: false, group: "fill" },
  { key: "borderTopWidth", css: "border-top-width", inherited: false, group: "stroke" },
  { key: "borderTopColor", css: "border-top-color", inherited: false, group: "stroke" },
  { key: "opacity", css: "opacity", inherited: false, group: "appearance" },
  { key: "borderRadius", css: "border-radius", inherited: false, group: "appearance" },
  { key: "padding", css: "padding", inherited: false, group: "appearance" },
  { key: "wordSpacing", css: "word-spacing", inherited: true, group: "advanced" },
  { key: "whiteSpace", css: "white-space", inherited: false, group: "advanced" },
  { key: "wordBreak", css: "word-break", inherited: false, group: "advanced" },
  { key: "overflowWrap", css: "overflow-wrap", inherited: false, group: "advanced" },
  { key: "textOverflow", css: "text-overflow", inherited: false, group: "advanced" },
  { key: "webkitTextStrokeWidth", css: "-webkit-text-stroke-width", inherited: false, group: "stroke" },
  { key: "webkitTextStrokeColor", css: "-webkit-text-stroke-color", inherited: false, group: "stroke" },
];

export const CONTAINER_PROPERTY_CATALOG: PropertyDef[] = [
  { key: "backgroundColor", css: "background-color", inherited: false, group: "fill" },
  { key: "borderWidth", css: "border-top-width", inherited: false, group: "stroke" },
  { key: "borderStyle", css: "border-top-style", inherited: false, group: "stroke" },
  { key: "borderColor", css: "border-top-color", inherited: false, group: "stroke" },
  { key: "opacity", css: "opacity", inherited: false, group: "appearance" },
  { key: "borderRadius", css: "border-radius", inherited: false, group: "appearance" },
  { key: "padding", css: "padding", inherited: false, group: "appearance" },
  { key: "boxShadow", css: "box-shadow", inherited: false, group: "appearance" },
  { key: "display", css: "display", inherited: false, group: "layout" },
  { key: "gap", css: "gap", inherited: false, group: "layout" },
  { key: "flexDirection", css: "flex-direction", inherited: false, group: "layout" },
  { key: "alignItems", css: "align-items", inherited: false, group: "layout" },
  { key: "justifyContent", css: "justify-content", inherited: false, group: "layout" },
  { key: "overflow", css: "overflow", inherited: false, group: "layout" },
  { key: "margin", css: "margin", inherited: false, group: "advanced" },
];

export function getCatalogForKind(kind: ElementKind): PropertyDef[] {
  return kind === "text" ? TEXT_PROPERTY_CATALOG : CONTAINER_PROPERTY_CATALOG;
}

export const FONT_WEIGHT_OPTIONS = [400, 500, 600, 700, 800, 900];

export const TEXT_ALIGN_OPTIONS = [
  "left",
  "center",
  "right",
  "justify",
] as const;

export const BORDER_STYLE_OPTIONS = [
  "none",
  "solid",
  "dashed",
  "dotted",
  "double",
] as const;

export const DISPLAY_OPTIONS = [
  "block",
  "flex",
  "grid",
  "inline",
  "inline-block",
  "inline-flex",
  "none",
] as const;

export const FLEX_DIRECTION_OPTIONS = ["row", "column", "row-reverse", "column-reverse"] as const;

export const ALIGN_ITEMS_OPTIONS = [
  "stretch",
  "flex-start",
  "flex-end",
  "center",
  "baseline",
] as const;

export const JUSTIFY_CONTENT_OPTIONS = [
  "flex-start",
  "flex-end",
  "center",
  "space-between",
  "space-around",
  "space-evenly",
] as const;

export const OVERFLOW_OPTIONS = ["visible", "hidden", "auto", "scroll"] as const;
