export const CONTENT_STRATEGIST_DEFAULT_TASK =
  "Execute phases A–E. Use list/select tools for palette and fonts. Build hero (title+subtitle only in hero.blocks) + hero-stats nestedSection with 3 kpi_block entries (content as {value,label} objects) + footer section. Call finalize_strategist_handoff with the §6 JSON shape. If ok:false, read errors and fix—max 3 attempts. Stop when ok:true.";

export function buildContentStrategistHumanContent(
  task: string,
  userMessage: string
): string {
  return `${task}\n\n${userMessage}`;
}
