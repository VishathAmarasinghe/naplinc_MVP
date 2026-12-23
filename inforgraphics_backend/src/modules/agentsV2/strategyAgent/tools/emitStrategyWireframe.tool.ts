import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import {
  emitStrategyWireframeInputSchema,
  type StrategyWireframeDocument,
} from "../../shared/contracts/strategyAgreement.schema";
import {
  validateWireframeCss,
  validateWireframeHtml,
} from "../services/validateWireframeDocument";
import { compileWireframeFromSections } from "../services/compileWireframeFromSections";
import {
  enrichWireframeSections,
  validateWireframeSectionRichness,
} from "../services/enrichWireframeSections";

export function executeEmitStrategyWireframe(
  raw: unknown,
  deps: StrategyAgentDeps
): { ok: boolean; message: string; document?: StrategyWireframeDocument; errors?: string[] } {
  const parsed = emitStrategyWireframeInputSchema.safeParse(
    unwrapToolArgs(raw)
  );
  if (!parsed.success) {
    return {
      ok: false,
      message: "Wireframe validation failed.",
      errors: parsed.error.issues.map((i) => i.message),
    };
  }

  const { sections: rawSections, chatSummary, title } = parsed.data;
  const sections = enrichWireframeSections(rawSections);
  const richnessErrors = validateWireframeSectionRichness(sections);
  if (richnessErrors.length > 0) {
    return {
      ok: false,
      message:
        "Wireframe sections need more concrete content. Add 2–4 specific bullets per column/section (inferred from topic). Labels alone are not enough.",
      errors: richnessErrors,
    };
  }

  const compiled = compileWireframeFromSections(sections);
  const bodyHtml = compiled.html;
  const css = compiled.css;
  const htmlErrors = validateWireframeHtml(bodyHtml);
  const cssErrors = validateWireframeCss(css);
  const errors = [...htmlErrors, ...cssErrors];
  if (errors.length > 0) {
    return { ok: false, message: "Wireframe document rejected.", errors };
  }

  const document: StrategyWireframeDocument = {
    title,
    sections,
    html: bodyHtml.trim(),
    css: css.trim(),
    chatSummary,
  };

  deps.toolContext.wireframeDocument = document;
  deps.toolContext.agreementSections = sections;
  deps.toolContext.wireframeEmittedThisTurn = true;

  deps.toolContext.emit({
    type: "strategy.wireframe.ready",
    sections,
    html: document.html,
    css: document.css,
    title,
    chatSummary,
  });

  return {
    ok: true,
    message: `Wireframe saved (${sections.length} sections). User sees bullets in chat and wireframe on canvas. Reply with 1–2 sentences only — ask if it matches. Do NOT repeat sections or offer to generate a wireframe.`,
    document,
  };
}

export function createEmitStrategyWireframeTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof emitStrategyWireframeInputSchema>) =>
      JSON.stringify(executeEmitStrategyWireframe(args, deps)),
    {
      name: "emit_strategy_wireframe",
      description: `Deliver the spatial structure proposal: sections (chat bullets) + wireframe HTML/CSS (canvas) in ONE call.

REQUIRED when interview intake is complete (goal + audience known) or user requests structure changes.
Do NOT say "placed on canvas" unless this tool returns ok: true in the same turn.

MANDATORY whenever you propose or revise structure — same turn, not a follow-up.
Call BEFORE any user-facing structure text. Do not list sections in chat; put them here.

Required:
- sections[]: id, title, layout, heightPct
- Every section needs **concrete discussion bullets** you infer from the topic (not labels only)
- heading/footer/full_width: bullets[] with 2–6 specific points each
- two_column/three_column: columns[] each with label + bullets[] (min 2 bullets per column)
- Example column bullet: "Agent-assisted code review flags security issues pre-PR" — NOT "Left: Coding"

bodyHtml and css are optional — the server compiles canvas HTML/CSS from sections[] automatically.

Spatial rules:
- Max 2 full_width sections per wireframe
- Comparison/catalog/process content MUST use two_column or three_column (not stacked full_width rows)
- Merge related list items into one grid section (e.g. 6 phases → one phase grid, not 6 rows)

Never ask the user if you should generate a wireframe — this tool IS the proposal.`,
      schema: emitStrategyWireframeInputSchema,
    }
  );
}
