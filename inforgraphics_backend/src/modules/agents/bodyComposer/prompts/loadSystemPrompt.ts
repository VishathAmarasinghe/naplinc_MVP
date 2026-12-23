import fs from "fs";
import path from "path";

let cached: string | null = null;

export function resolveBodyComposerPromptPath(): string {
  const candidates = [
    path.join(__dirname, "bodyComposer.system.md"),
    path.join(
      process.cwd(),
      "src/modules/agents/bodyComposer/prompts/bodyComposer.system.md"
    ),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("bodyComposer.system.md not found");
}

export function loadBodyComposerSystemPrompt(): string {
  if (cached) return cached;
  cached = fs.readFileSync(resolveBodyComposerPromptPath(), "utf8").trim();
  return cached;
}

type ContentPlanShape = {
  title?: string;
  sections?: Array<{ band?: string; id?: string }>;
  designSystem?: { colorPresetId?: string; fontComboId?: string };
};

export function buildBodyComposerUserMessage(contentPlan: unknown): string {
  const plan = contentPlan as ContentPlanShape;
  const bodySections =
    plan.sections?.filter((s) => s.band === "body").map((s) => s.id) ?? [];

  return [
    "Build a complete PostDesignSpec for this infographic using the LLM workflow in your system prompt.",
    "",
    "Requirements:",
    "- Call get_canvas_context, then select and preview header + footer templates.",
    `- Design ${bodySections.length} body section(s): ${bodySections.join(", ") || "(see plan)"}.`,
    "- One preview_* call per body cell; use diagram tools for diagramDescription sections.",
    "- Meaningful column/section titles from the plan — never literal \"Left\" / \"Right\".",
    "- For 2-column sections: preview_card_html twice with cellId `{sectionId}_left` and `{sectionId}_right`.",
    "- End with assemble_post_design_from_previews OR finalize_post_design (ok: true).",
    "- Do not write markdown essays between tools.",
    plan.designSystem?.colorPresetId
      ? `- Color preset: ${plan.designSystem.colorPresetId}`
      : "",
    plan.designSystem?.fontComboId
      ? `- Font combo: ${plan.designSystem.fontComboId}`
      : "",
    "",
    "ContentPlan JSON:",
    JSON.stringify(contentPlan, null, 2),
  ]
    .filter(Boolean)
    .join("\n");
}
