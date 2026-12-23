import type {
  AgentsV2StreamEvent,
  CotStepId,
  CotStepStatus,
  PipelinePhase,
} from "@/types/agentsV2Events";

export type LayoutAction =
  | { type: "set_title"; title: string }
  | { type: "set_scaffold"; layout: Record<string, unknown> }
  | { type: "apply_patch"; patch: unknown }
  | { type: "set_full_layout"; layout: Record<string, unknown> }
  | { type: "set_html_css"; html: string; css: string };

export type ChatStatePatch = {
  phase?: PipelinePhase;
  reasoningAppend?: string;
  reasoningReplace?: string;
};

export type ReduceResult = {
  chatPatch: ChatStatePatch;
  layoutActions: LayoutAction[];
  cotStepStatuses?: Partial<Record<CotStepId, CotStepStatus>>;
};

export function deriveCotStepStatuses(phase: PipelinePhase): Record<CotStepId, CotStepStatus> {
  const base: Record<CotStepId, CotStepStatus> = {
    route: "pending",
    draft: "pending",
    design: "pending",
    plan: "pending",
    compile: "pending",
    validate: "pending",
  };

  switch (phase) {
    case "idle":
      return base;
    case "strategy":
      return { ...base, route: "complete", draft: "active", design: "pending" };
    case "layout_plan":
    case "compose":
      return {
        ...base,
        route: "complete",
        draft: "complete",
        design: "complete",
        plan: "active",
      };
    case "compile":
      return {
        ...base,
        route: "complete",
        draft: "complete",
        design: "complete",
        plan: "complete",
        compile: "active",
      };
    case "validate":
      return {
        ...base,
        route: "complete",
        draft: "complete",
        design: "complete",
        plan: "complete",
        compile: "complete",
        validate: "active",
      };
    case "done":
      return {
        route: "complete",
        draft: "complete",
        design: "complete",
        plan: "complete",
        compile: "complete",
        validate: "complete",
      };
    case "error":
      return base;
    default:
      return base;
  }
}

export function reducePipelineEvent(event: AgentsV2StreamEvent): ReduceResult {
  const layoutActions: LayoutAction[] = [];
  const chatPatch: ChatStatePatch = {};
  let cotStepStatuses: Partial<Record<CotStepId, CotStepStatus>> | undefined;

  switch (event.type) {
    case "run_started":
      chatPatch.phase = "strategy";
      chatPatch.reasoningAppend = `Starting layout run for "${event.topic}".\n`;
      layoutActions.push({ type: "set_title", title: event.topic });
      break;

    case "intent.routed":
      chatPatch.phase = "strategy";
      chatPatch.reasoningAppend = `Routed to ${event.route.storyArchetypeLabel ?? event.route.storyArchetypeId ?? "story"} archetype`;
      if (event.route.layoutPatternId) {
        chatPatch.reasoningAppend += ` (${event.route.layoutPatternId})`;
      }
      chatPatch.reasoningAppend += ".\n";
      cotStepStatuses = { route: "complete", draft: "active" };
      break;

    case "strategy.wireframe.ready":
      chatPatch.phase = "strategy";
      chatPatch.reasoningAppend = `Wireframe updated (${event.sections.length} sections).\n`;
      layoutActions.push({ type: "set_html_css", html: event.html, css: event.css });
      cotStepStatuses = { route: "complete", draft: "active" };
      break;

    case "section.draft":
      chatPatch.phase = "strategy";
      chatPatch.reasoningAppend = `Drafting section "${event.sectionId}"`;
      if (event.section.purpose) {
        chatPatch.reasoningAppend += `: ${event.section.purpose}`;
      }
      chatPatch.reasoningAppend += ".\n";
      break;

    case "design.creation.started":
      chatPatch.phase = "compose";
      chatPatch.reasoningAppend = `Designing "${event.title}" (${event.sectionCount} sections)…\n`;
      cotStepStatuses = { draft: "complete", design: "active", plan: "complete" };
      break;

    case "design.creation.complete":
      chatPatch.reasoningAppend = event.validationOk
        ? "Design document validated.\n"
        : "Design applied with validation warnings.\n";
      cotStepStatuses = { design: "complete", compile: "complete" };
      break;

    case "design.palette_selected":
      chatPatch.reasoningAppend = `Selected palette ${event.colorPresetName ?? event.colorPresetId}.\n`;
      cotStepStatuses = { design: "active" };
      break;

    case "design.font_selected":
      chatPatch.reasoningAppend = `Selected fonts ${event.fontComboLabel ?? event.fontComboId}.\n`;
      cotStepStatuses = { design: "active" };
      break;

    case "design.icons_suggested":
      chatPatch.reasoningAppend = `Icon style: ${event.prefix} (${event.count} matches).\n`;
      break;

    case "tool_call_started":
      chatPatch.reasoningAppend = `Running ${event.toolName}…\n`;
      break;

    case "tool_call_completed":
      chatPatch.reasoningAppend = `Finished ${event.toolName}.\n`;
      break;

    case "assistant_delta":
      break;

    case "reasoning_delta":
      chatPatch.reasoningAppend = event.text;
      break;

    case "content.planned":
      chatPatch.phase = "strategy";
      chatPatch.reasoningAppend = `Content plan ready: ${event.sectionCount} sections (${event.bodySectionCount} body).\n`;
      cotStepStatuses = { draft: "complete", design: "active" };
      break;

    case "handoff_complete":
      chatPatch.phase = "strategy";
      chatPatch.reasoningAppend = `${event.chatSummary}\n`;
      if (event.contentPlan.title) {
        layoutActions.push({ type: "set_title", title: event.contentPlan.title });
      }
      cotStepStatuses = { draft: "complete", design: "complete", plan: "active" };
      break;

    case "post_design.ready":
      chatPatch.phase = "compose";
      chatPatch.reasoningAppend = "Post design spec finalized.\n";
      cotStepStatuses = { plan: "complete", compile: "active" };
      break;

    case "body.layout.planned":
      chatPatch.phase = "compose";
      chatPatch.reasoningAppend = `Composing body (${event.bodySectionCount} sections)…\n`;
      cotStepStatuses = { draft: "complete", design: "complete", plan: "active" };
      break;

    case "template.preview.completed":
      chatPatch.reasoningAppend = `Previewed ${event.registry} template ${event.templateId}.\n`;
      break;

    case "template.selected":
      chatPatch.reasoningAppend = `Selected ${event.band} template ${event.templateId}.\n`;
      break;

    case "body.assembly.completed":
      chatPatch.reasoningAppend = `Body assembled (${event.rowCount} rows, ${event.cellCount} cells).\n`;
      cotStepStatuses = { plan: "complete", compile: "active" };
      break;

    case "body.validation.completed":
      chatPatch.reasoningAppend = event.ok
        ? "Body HTML validation passed.\n"
        : "Body HTML validation reported issues.\n";
      break;

    case "composition.document.ready":
      chatPatch.phase = "done";
      chatPatch.reasoningAppend = "Composed infographic HTML applied to canvas.\n";
      cotStepStatuses = deriveCotStepStatuses("done");
      break;

    case "strategy.complete":
      chatPatch.phase = "layout_plan";
      chatPatch.reasoningAppend = "Content strategy complete. Designing body with templates…\n";
      cotStepStatuses = { draft: "complete", design: "complete", plan: "active" };
      break;

    case "layout.zone.draft":
      chatPatch.phase = "layout_plan";
      chatPatch.reasoningAppend = `Planning zones for ${event.sectionId}…\n`;
      break;

    case "layout.plan.ready":
      chatPatch.phase = "layout_plan";
      chatPatch.reasoningAppend = "Spatial blueprint ready.\n";
      cotStepStatuses = { plan: "complete" };
      break;

    case "layout.scaffold.ready":
      chatPatch.phase = "compile";
      chatPatch.reasoningAppend = "Scaffold ready. Compiling sections…\n";
      layoutActions.push({ type: "set_scaffold", layout: event.layout });
      cotStepStatuses = { plan: "complete", compile: "active" };
      break;

    case "section.compile.started":
      chatPatch.phase = "compile";
      break;

    case "layout.patch":
      chatPatch.phase = "compile";
      layoutActions.push({ type: "apply_patch", patch: event.patch });
      break;

    case "section.compile.completed":
    case "section.compile.failed":
    case "layout.section.fixed":
      chatPatch.phase = "compile";
      break;

    case "layout.update":
      chatPatch.phase = "compile";
      layoutActions.push({ type: "set_full_layout", layout: event.layout });
      break;

    case "layout.validation.started":
      chatPatch.phase = "validate";
      chatPatch.reasoningAppend = "Running layout validation…\n";
      cotStepStatuses = { compile: "complete", validate: "active" };
      break;

    case "layout.validation.passed":
      chatPatch.phase = "validate";
      chatPatch.reasoningAppend = "Validation passed.\n";
      cotStepStatuses = { validate: "complete" };
      break;

    case "layout.validation.failed":
      chatPatch.phase = "validate";
      chatPatch.reasoningAppend = `Validation found ${event.errors.length} issue(s).\n`;
      cotStepStatuses = { validate: "active" };
      break;

    case "layout.document.ready":
      chatPatch.phase = "done";
      layoutActions.push({ type: "set_full_layout", layout: event.layout });
      break;

    case "run_finished":
      chatPatch.phase = "done";
      if (event.warning) {
        chatPatch.reasoningAppend = `${event.warning}\n`;
      }
      cotStepStatuses = deriveCotStepStatuses("done");
      break;

    case "error":
      chatPatch.phase = "error";
      chatPatch.reasoningAppend = `Error: ${event.message}\n`;
      break;

    default:
      break;
  }

  return { chatPatch, layoutActions, cotStepStatuses };
}

export function buildSummaryText(params: {
  topic: string | null;
  sectionCount: number;
  validationPassed: boolean | null;
  usedFallback?: boolean;
  warning?: string;
}): string {
  const parts: string[] = [];
  if (params.topic) {
    parts.push(`Your infographic for **${params.topic}** is ready on the canvas.`);
  } else {
    parts.push("Your infographic layout is ready on the canvas.");
  }
  if (params.sectionCount > 0) {
    parts.push(`Compiled ${params.sectionCount} section${params.sectionCount === 1 ? "" : "s"}.`);
  }
  if (params.validationPassed === false) {
    parts.push("Some validation issues were auto-corrected.");
  }
  if (params.usedFallback) {
    parts.push("Some sections used deterministic fallbacks.");
  }
  if (params.warning) {
    parts.push(params.warning);
  }
  return parts.join(" ");
}

export function toolDisplayTitle(toolName: string): string {
  const map: Record<string, string> = {
    emit_section_draft: "Draft section",
    select_color_palette: "Choose palette",
    select_font_combo: "Choose fonts",
    suggest_icons: "Icon style",
    finalize_semantic_spec: "Finalize strategy",
    emit_strategy_wireframe: "Update wireframe",
    finalize_design_blueprint: "Lock blueprint",
    finalize_content_plan: "Finalize content plan",
    finalize_post_design: "Finalize post design",
    compose_post_document: "Compose document",
    validate_body_html: "Validate body HTML",
    bind_card_template: "Bind card",
    bind_html_diagram: "Bind diagram",
    list_card_templates: "List card templates",
    list_html_diagram_templates: "List HTML diagrams",
    filter_svg_diagrams: "Filter SVG diagrams",
    get_canvas_context: "Canvas context",
    route_brief: "Route brief",
  };
  return map[toolName] ?? toolName.replace(/_/g, " ");
}
