export const LAYOUT_COMPILER_DEFAULT_TASK =
  "Design the spatial layout (zones, eye flow, spacing, hierarchy) from the handoff, then compile to a valid LayoutDocument on the 12×24 grid. Validate before finalize.";

export function buildLayoutCompilerHumanContent(task: string, handoffMessage: string): string {
  return `${task}\n\n${handoffMessage}`;
}
