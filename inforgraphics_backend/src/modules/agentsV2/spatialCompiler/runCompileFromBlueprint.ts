import type { CompileOrchestratorOptions, CompileOrchestratorResult } from "./runCompileOrchestrator";
import { runCompileOrchestrator } from "./runCompileOrchestrator";

export type CompileFromBlueprintResult = CompileOrchestratorResult;

export type CompileStreamEmit = CompileOrchestratorOptions["emit"];

export async function compileFromBlueprint(
  spec: Parameters<typeof runCompileOrchestrator>[0],
  blueprint: Parameters<typeof runCompileOrchestrator>[1],
  emit?: CompileStreamEmit,
  options?: Omit<CompileOrchestratorOptions, "emit">
): Promise<CompileFromBlueprintResult> {
  return runCompileOrchestrator(spec, blueprint, { emit, ...options });
}
