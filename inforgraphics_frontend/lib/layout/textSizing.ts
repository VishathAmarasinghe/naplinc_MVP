import type { TextVariant } from "@/types/textTypography";

/** Share of cell height allocated to one line of text, by variant */
const HEIGHT_RATIO: Record<TextVariant, number> = {
  title: 0.68,
  subtitle: 0.48,
  stat: 0.72,
  label: 0.46,
  body: 0.34,
  caption: 0.4,
};

/** Expected max lines when fitting text inside the cell */
export const MAX_LINES: Record<TextVariant, number> = {
  title: 1,
  subtitle: 2,
  stat: 1,
  label: 1,
  body: 4,
  caption: 2,
};

/** Line height multiplier (must match renderer) */
export const TEXT_LINE_HEIGHT = 1.28;

/** Extra vertical room for descenders (g, y, p) below the last line */
const DESCENDER_PADDING = 1.06;

const AVG_CHAR_WIDTH_EM = 0.58;
const MIN_FONT_PX = 11;
const FIT_SHRINK_STEP = 0.94;
const MAX_FIT_ITERATIONS = 32;

export function estimateWrappedLineCount(
  content: string,
  cellWidth: number,
  fontSize: number,
  fontWeight?: number
): number {
  const charEm = charWidthEm(fontWeight);
  const charsPerLine = Math.max(
    1,
    Math.floor(cellWidth / (fontSize * charEm))
  );
  return Math.ceil(content.length / charsPerLine);
}

function blockHeightPx(lineCount: number, fontSize: number): number {
  return lineCount * fontSize * TEXT_LINE_HEIGHT * DESCENDER_PADDING;
}

/**
 * Computes font size (canvas px) from grid cell dimensions.
 * Shrinks type when copy would wrap beyond the variant's max lines or overflow cell height.
 */
function charWidthEm(fontWeight?: number): number {
  if (fontWeight != null && fontWeight >= 600) return 0.62;
  return AVG_CHAR_WIDTH_EM;
}

export function computeFontSizeFromGrid(
  cellWidth: number,
  cellHeight: number,
  content: string,
  variant: TextVariant,
  fontWeight?: number
): number {
  const maxLines = MAX_LINES[variant];
  const heightRatio = HEIGHT_RATIO[variant];
  const charCount = Math.max(content.length, 1);
  const charEm = charWidthEm(fontWeight);

  const maxFromHeight =
    ((cellHeight / maxLines) * heightRatio) / TEXT_LINE_HEIGHT;
  const maxFromWidthOneLine = cellWidth / (charCount * charEm);

  let fontSize = Math.min(maxFromHeight, maxFromWidthOneLine);
  const maxBlockHeight = cellHeight * 0.9;

  for (let i = 0; i < MAX_FIT_ITERATIONS; i++) {
    const lines = estimateWrappedLineCount(
      content,
      cellWidth,
      fontSize,
      fontWeight
    );
    const blockHeight = blockHeightPx(lines, fontSize);

    if (lines <= maxLines && blockHeight <= maxBlockHeight) {
      break;
    }

    fontSize *= FIT_SHRINK_STEP;
  }

  const maxPx = (cellHeight / maxLines) * 0.9;
  fontSize = Math.max(MIN_FONT_PX, Math.min(fontSize, maxPx));

  return Math.round(fontSize);
}

export function resolveTextVariant(
  typographyVariant: TextVariant | undefined,
  role: TextVariant | undefined
): TextVariant {
  return typographyVariant ?? role ?? "body";
}
