import { CLOSING_LAYOUT, COVER_LAYOUT, FOOTER_ZONE, ICON_SIZE_RANGE, LENDERS_MAX, MAX_ELEMENTS_PER_PAGE, MAX_HTML_BYTES, MIN_BODY_PX, MIN_CONTRAST, SHEET_LIMITS, SHEET_SIZES, TEAM_FILL_MAX_GAP, TEAM_LIMITS } from '@vb/schema';
import { AGENT_FOOTER_NAME } from './footer.ts';

/** The numbers and names design_agent.md speaks of, from the constants the checks use: prompt and check cannot disagree. */
export const designVars = (): Record<string, string> => ({
  footerTop: String(FOOTER_ZONE.top), footerBottom: String(FOOTER_ZONE.bottom), footerName: AGENT_FOOTER_NAME, lowestContent: String(FOOTER_ZONE.top - TEAM_FILL_MAX_GAP), boxEnd: String(FOOTER_ZONE.top - 10),
  labelMin: String(SHEET_SIZES.label[0]), minText: String(MIN_BODY_PX), minContrast: String(MIN_CONTRAST), iconMin: String(ICON_SIZE_RANGE[0]), iconMax: String(ICON_SIZE_RANGE[1]),
  maxElements: String(MAX_ELEMENTS_PER_PAGE), maxKb: String(Math.floor(MAX_HTML_BYTES / 1024)), reviewWords: String(TEAM_LIMITS.reviewMinWords),
  lendersMax: String(LENDERS_MAX), coverLayout: COVER_LAYOUT, closingLayout: CLOSING_LAYOUT, layoutsMin: String(SHEET_LIMITS.layoutsMin), layoutsMax: String(SHEET_LIMITS.layoutsMax),
});
