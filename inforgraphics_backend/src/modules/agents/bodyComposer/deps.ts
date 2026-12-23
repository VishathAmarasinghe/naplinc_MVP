import type { BodyComposerRunContext } from "./types";

export type BodyComposerDeps = {
  runContext: BodyComposerRunContext;
};

export function createBodyComposerDeps(
  runContext: BodyComposerRunContext
): BodyComposerDeps {
  return { runContext };
}
