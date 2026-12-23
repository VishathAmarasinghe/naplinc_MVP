import { normalizeStrategistHandoffInput } from "../contentStrategist/lib/handoffNormalize";
import { validateAndFixHandoffIconSemantics } from "../contentStrategist/lib/validateHandoffIcons";
import { strategistHandoffSchema } from "../contentStrategist/schemas/strategistHandoff.schema";
import { compileHandoffLlmStepwise } from "./lib/llmStepwiseOrchestrator";
import { layoutCompilerRunInputSchema } from "./schemas/layoutCompilerInput.schema";
import type { LayoutCompilerRunInput, LayoutDocument } from "./types";

export type RunLayoutCompilerOptions = {
  model?: string;
  temperature?: number;
  signal?: AbortSignal;
};

export type RunLayoutCompilerResult = {
  layoutDocument: LayoutDocument;
  chatSummary: string;
  warning?: string;
  usedFallback: boolean;
  mode: "llm_stepwise";
  fallbackPartIds: string[];
};

/**
 * LLM-led stepwise layout compile (one ReAct episode per part).
 * Deterministic builders run only as per-part fallback after retries.
 */
export async function runLayoutCompiler(
  input: LayoutCompilerRunInput,
  options?: RunLayoutCompilerOptions
): Promise<RunLayoutCompilerResult> {
  const parsed = layoutCompilerRunInputSchema.parse(input);
  let handoff = strategistHandoffSchema.parse(
    normalizeStrategistHandoffInput(parsed.handoff)
  );

  const iconValidation = await validateAndFixHandoffIconSemantics(handoff);
  if (!iconValidation.ok) {
    throw new Error(iconValidation.errors.join("; "));
  }
  handoff = iconValidation.handoff;

  const result = await compileHandoffLlmStepwise(handoff, {
    signal: options?.signal,
    model: options?.model,
    temperature: options?.temperature,
  });

  return {
    layoutDocument: result.layoutDocument,
    chatSummary: result.chatSummary,
    usedFallback: result.usedFallback,
    mode: "llm_stepwise",
    fallbackPartIds: result.fallbackPartIds,
    warning:
      result.usedFallback && result.fallbackPartIds.length > 0
        ? `Deterministic fallback used for: ${result.fallbackPartIds.join(", ")}.`
        : undefined,
  };
}
