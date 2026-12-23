import fs from "fs";
import path from "path";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";

let cachedBlueprintPrompt: string | null = null;

function resolveBlueprintPromptPath(): string {
  return path.join(__dirname, "strategyArchitect.system.md");
}

export function loadStrategyArchitectPrompt(): string {
  if (cachedBlueprintPrompt) return cachedBlueprintPrompt;
  cachedBlueprintPrompt = fs.readFileSync(resolveBlueprintPromptPath(), "utf8").trim();
  return cachedBlueprintPrompt;
}

export function buildStrategySystemPrompt(route: IntentRoute): string {
  const base = loadStrategyArchitectPrompt();

  return [
    base,
    "",
    "---",
    "",
    "# INTENT ROUTE (ALREADY APPLIED)",
    "",
    JSON.stringify(route, null, 2),
    "",
    `Use archetypeId: "${route.archetypeId}"`,
    "",
    "## REQUIRED WORKFLOW",
    "1. `emit_blueprint_section_draft` — once per section (2–6 sections).",
    "2. `finalize_design_blueprint` — once with complete blueprint (sections from drafts).",
    "",
    "Do NOT call catalog tools on first pass.",
    "Do NOT output HTML, templates, or grid coordinates.",
  ].join("\n");
}

export function buildStrategyUserMessage(brief: UserBrief): string {
  return [
    "User brief (JSON). Intent route is in the system prompt.",
    "",
    JSON.stringify(brief, null, 2),
  ].join("\n");
}

let cachedInterviewPrompt: string | null = null;

function resolveInterviewPromptPath(): string {
  return path.join(__dirname, "strategyInterview.system.md");
}

export function loadStrategyInterviewPrompt(): string {
  if (cachedInterviewPrompt) return cachedInterviewPrompt;
  cachedInterviewPrompt = fs
    .readFileSync(resolveInterviewPromptPath(), "utf8")
    .trim();
  return cachedInterviewPrompt;
}

let cachedWireframeRef: string | null = null;

function resolveWireframeRefPath(): string {
  return path.join(__dirname, "wireframeReference.system.md");
}

function loadWireframeReferencePrompt(): string {
  if (cachedWireframeRef) return cachedWireframeRef;
  cachedWireframeRef = fs
    .readFileSync(resolveWireframeRefPath(), "utf8")
    .trim();
  return cachedWireframeRef;
}

const CANVAS_PX: Record<string, { width: number; height: number }> = {
  linkedin_1_1: { width: 1080, height: 1080 },
  linkedin_4_5: { width: 1080, height: 1350 },
};

export function buildStrategyInterviewSystemPrompt(
  route: IntentRoute,
  options?: {
    gatheredContext?: Record<string, unknown>;
    brief?: UserBrief;
    agreementSections?: unknown[];
    userTurnCount?: number;
    hasWireframe?: boolean;
  }
): string {
  const base = loadStrategyInterviewPrompt();
  const wireframeRef = loadWireframeReferencePrompt();
  const ctx =
    options?.gatheredContext && Object.keys(options.gatheredContext).length > 0
      ? JSON.stringify(options.gatheredContext, null, 2)
      : "(none yet)";

  const preset = options?.brief?.canvasPreset ?? "linkedin_1_1";
  const size = CANVAS_PX[preset] ?? CANVAS_PX.linkedin_1_1;

  const agreement =
    options?.agreementSections && options.agreementSections.length > 0
      ? JSON.stringify(options.agreementSections, null, 2)
      : "(none yet)";

  return [
    base,
    "",
    "---",
    "",
    "# WIREFRAME HTML/CSS REFERENCE",
    "",
    wireframeRef,
    "",
    "---",
    "",
    "# CANVAS (fixed size for wireframe)",
    "",
    `Preset: ${preset}`,
    `Size: ${size.width}×${size.height}px`,
    "Wireframe must fill this area with flex layout — no empty bottom gap.",
    "",
    "# INTENT ROUTE (ALREADY APPLIED)",
    "",
    JSON.stringify(route, null, 2),
    "",
    "# GATHERED CONTEXT",
    ctx,
    "",
    `# SESSION STATE`,
    `User turns so far: ${options?.userTurnCount ?? 1}`,
    `Wireframe already on canvas: ${options?.hasWireframe ? "yes" : "no"}`,
    "",
    "# CURRENT AGREEMENT SECTIONS (from last wireframe tool call)",
    agreement,
    "",
    "## REMINDER — STRICT TURN FLOW",
    "Every reply uses `<process>` then `<answer>`.",
    "",
    "**Turn actions (pick ONE path per turn):**",
    "1. INTERVIEW: call record_gathered_context ONCE (if new facts) → ask ONE question in <answer>. Do NOT emit wireframe on turn 1 unless user explicitly said audience + goal + depth.",
    "2. STRUCTURE: when goal + audience are known (usually turn 2–3) → call emit_strategy_wireframe FIRST → then confirmation in <answer>.",
    "",
    "record_gathered_context: max ONCE per turn; never call twice in a row.",
    "emit_strategy_wireframe: required before any 'placed on canvas' language.",
    "Never describe section lists in chat, reasoning, or <process> — only inside the wireframe tool.",
    "After wireframe tool succeeds: ask if canvas structure matches (1–2 sentences).",
    "Infer content bullets; never ask user for sections, pillars, or benefit lists.",
    "DESIGN MODE begins only after emit_strategy_wireframe succeeds.",
    "",
    "## STREAMING FORMAT (required every reply)",
    "Emit two tagged sections in order:",
    "1) `<process>…</process>` — brief work log only (2–5 sentences; no raw JSON).",
    "2) `<answer>…</answer>` — ONLY the user-facing message (one question or 1–2 confirmation sentences).",
    "Never repeat `<process>` content inside `<answer>`. Never skip tags.",
  ].join("\n");
}
