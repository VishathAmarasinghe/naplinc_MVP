import { CLOSING_LAYOUT, COVER_LAYOUT, DECORATIONS, FOOTER_ZONE, GRADIENTS, ICON_SIZE_RANGE, LENDERS_MAX, MAX_ELEMENTS_PER_PAGE, MAX_HTML_BYTES, MIN_BODY_PX, MIN_CONTRAST, PATTERNS, SHEET_LIMITS, SHEET_SIZES, TEAM_FILL_MAX_GAP, TEAM_LIMITS, TEXTURES } from '@vb/schema';
import { AGENT_FOOTER_NAME } from './footer.ts';
import { LOUDEST } from './sheet.ts';

const names = (list: readonly { slug: string }[]) => list.map((x) => x.slug).join(', ');

/** The numbers and names design_agent.md speaks of, from the constants the checks use: prompt and check cannot disagree. */
export const designVars = (): Record<string, string> => ({
  footerTop: String(FOOTER_ZONE.top), footerBottom: String(FOOTER_ZONE.bottom), footerName: AGENT_FOOTER_NAME, lowestContent: String(FOOTER_ZONE.top - TEAM_FILL_MAX_GAP), boxEnd: String(FOOTER_ZONE.top - 10),
  gradientList: names(GRADIENTS), patternList: names(PATTERNS), textureList: names(TEXTURES), decorationList: names(DECORATIONS), loudest: String(LOUDEST),
  labelMin: String(SHEET_SIZES.label[0]), minText: String(MIN_BODY_PX), minContrast: String(MIN_CONTRAST), iconMin: String(ICON_SIZE_RANGE[0]), iconMax: String(ICON_SIZE_RANGE[1]),
  maxElements: String(MAX_ELEMENTS_PER_PAGE), maxKb: String(Math.floor(MAX_HTML_BYTES / 1024)), reviewWords: String(TEAM_LIMITS.reviewMinWords),
  lendersMax: String(LENDERS_MAX), coverLayout: COVER_LAYOUT, closingLayout: CLOSING_LAYOUT, layoutsMin: String(SHEET_LIMITS.layoutsMin), layoutsMax: String(SHEET_LIMITS.layoutsMax),
});
