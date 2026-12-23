export const CONTENT_STRATEGIST_DEFAULT_TASK =
  "1) get_canvas_context. 2) route_brief. 3) list/select palette and fonts. 4) suggest_icons when sections need icons. 5) finalize_content_plan with header + body + footer sections and layoutIntent per section. Enrich sparse briefs with multiple body sections. No HTML in output. Max 3 finalize attempts.";

export function buildContentStrategistHumanContent(
  task: string,
  userMessage: string
): string {
  return `${task}\n\n${userMessage}`;
}
