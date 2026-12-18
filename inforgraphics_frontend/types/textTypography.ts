/** Text alignment on the layout grid cell */
export type TextAlign = "left" | "center" | "right" | "justified";

/** CSS text-transform */
export type TextTransform = "none" | "uppercase" | "lowercase" | "capitalize";

/**
 * Semantic text variant — drives auto font size from grid cell dimensions.
 * Optional; `role` is used as fallback when variant is omitted.
 */
export type TextVariant = "title" | "subtitle" | "body" | "stat" | "label" | "caption";

/** Authoring-time typography (JSON / LLM output) */
export type TextTypography = {
  variant?: TextVariant;
  /** Font weight 100–900 */
  fontWeight?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  /** Marker-style background on the text glyphs only (not the full grid cell) */
  highlighted?: boolean;
  textAlign?: TextAlign;
  textTransform?: TextTransform;
  /** Reserved — custom fonts handled later */
  fontFamily?: string;
};

/** Resolved styles emitted by the layout compiler for the canvas */
export type TextRenderStyles = {
  fontSize: number;
  fontWeight: number;
  fontStyle: "normal" | "italic";
  textAlign: TextAlign;
  textTransform: TextTransform;
  textDecoration?: string;
  highlighted: boolean;
  fontFamily?: string;
  color?: string;
  variant: TextVariant;
  lineHeight: number;
  maxLines: number;
};
