import { fontFamilyStyle } from "@/lib/fonts/google-fonts";
import type { DesignThemeTokens } from "@/lib/theme/designColors";
import type { LayoutComponent } from "@/types/layoutDocument";
import type { TextRenderStyles, TextVariant } from "@/types/textTypography";
import {
  computeFontSizeFromGrid,
  MAX_LINES,
  resolveTextVariant,
  TEXT_LINE_HEIGHT,
} from "./textSizing";

export type DesignFontCompileContext = {
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
};

function resolveTextColor(
  variant: TextVariant,
  tokens: DesignThemeTokens
): string {
  if (variant === "title" || variant === "stat") return tokens.textPrimary;
  if (variant === "subtitle" || variant === "label" || variant === "caption") {
    return tokens.textSecondary;
  }
  return tokens.textPrimary;
}

function resolveFontFamily(
  variant: TextVariant,
  typoFamily: string | undefined,
  fonts: DesignFontCompileContext
): string | undefined {
  if (typoFamily) return fontFamilyStyle(typoFamily);
  if (variant === "title" || variant === "stat") {
    return fontFamilyStyle(fonts.headingFontFamily);
  }
  return fontFamilyStyle(fonts.bodyFontFamily);
}

const DEFAULT_ALIGN: Record<TextVariant, TextRenderStyles["textAlign"]> = {
  title: "center",
  subtitle: "center",
  stat: "center",
  label: "center",
  body: "left",
  caption: "left",
};

function clampFontWeight(weight: number): number {
  return Math.min(900, Math.max(100, Math.round(weight)));
}

function resolveFontWeight(
  component: LayoutComponent,
  variant: TextVariant
): number {
  const typo = component.typography;
  if (typo?.fontWeight != null) {
    return clampFontWeight(typo.fontWeight);
  }
  if (typo?.bold) return 700;
  if (variant === "title" || variant === "stat") return 700;
  if (variant === "subtitle" || variant === "label") return 600;
  return 400;
}

function resolveTextDecoration(
  component: LayoutComponent
): string | undefined {
  const typo = component.typography;
  const parts: string[] = [];
  if (typo?.underline) parts.push("underline");
  if (typo?.strikethrough) parts.push("line-through");
  return parts.length > 0 ? parts.join(" ") : undefined;
}

export function resolveTextRenderStyles(
  component: LayoutComponent,
  cell: { width: number; height: number },
  content: string,
  theme?: DesignThemeTokens,
  fonts?: DesignFontCompileContext
): TextRenderStyles {
  const variant = resolveTextVariant(
    component.typography?.variant,
    component.role
  );
  const typo = component.typography ?? {};

  const textAlign =
    typo.textAlign ?? component.align ?? DEFAULT_ALIGN[variant];
  const fontWeight = resolveFontWeight(component, variant);

  const resolvedWeight =
    fonts && (variant === "title" || variant === "stat")
      ? Number(fonts.headingFontWeight) || fontWeight
      : fonts
        ? Number(fonts.bodyFontWeight) || fontWeight
        : fontWeight;

  return {
    variant,
    fontSize: computeFontSizeFromGrid(
      cell.width,
      cell.height,
      content,
      variant,
      resolvedWeight
    ),
    fontWeight: resolvedWeight,
    fontStyle: typo.italic ? "italic" : "normal",
    textAlign,
    textTransform: typo.textTransform ?? "none",
    textDecoration: resolveTextDecoration(component),
    highlighted: typo.highlighted ?? false,
    fontFamily: typo.fontFamily
      ? fontFamilyStyle(typo.fontFamily)
      : fonts
        ? resolveFontFamily(variant, undefined, fonts)
        : undefined,
    color: theme ? resolveTextColor(variant, theme) : undefined,
    lineHeight: TEXT_LINE_HEIGHT,
    maxLines: MAX_LINES[variant],
  };
}
