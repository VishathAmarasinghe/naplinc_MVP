import type { ContentStrategistRunContext } from "./types";

export type ContentStrategistDeps = {
  /** Shared mutable state for a single agent run */
  runContext: ContentStrategistRunContext;
};

export function createContentStrategistDeps(
  runContext: ContentStrategistRunContext
): ContentStrategistDeps {
  return { runContext };
}
