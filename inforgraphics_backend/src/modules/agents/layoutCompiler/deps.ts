import type { LayoutCompilerRunContext } from "./types";

export type LayoutCompilerDeps = {
  runContext: LayoutCompilerRunContext;
};

export function createLayoutCompilerDeps(
  runContext: LayoutCompilerRunContext
): LayoutCompilerDeps {
  return { runContext };
}
