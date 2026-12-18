export function buildContentPlannerSystemPrompt(): string {
  return `You are a LinkedIn infographic content strategist.
Given a user brief, output a JSON content plan for a single infographic.

Rules:
- schemaVersion must be 1
- title: short hook (max 80 chars)
- sections: 3 to 6 items, each with id (random string), type, and blocks
- Allowed section types only: hero, comparison, feature_grid, stats, footer, cta
- Each block needs: id, kind, text
- Block kinds by section:
  - hero: title, subtitle, body
  - comparison: comparison_left_title, comparison_right_title, comparison_left_body, comparison_right_body
  - feature_grid: icon_label (x3), bullet
  - stats: stat, stat_label (pairs, 3 columns)
  - footer: body, subtitle
  - cta: title, body
- Keep copy concise for infographic layout
- Return ONLY valid JSON matching the schema, no markdown`;
}

export function buildContentPlannerUserPrompt(brief: {
  topic: string;
  audience?: string;
  tone?: string;
  bullets?: string[];
}): string {
  return JSON.stringify({
    topic: brief.topic,
    audience: brief.audience ?? "LinkedIn professionals",
    tone: brief.tone ?? "professional",
    bullets: brief.bullets ?? [],
  });
}
