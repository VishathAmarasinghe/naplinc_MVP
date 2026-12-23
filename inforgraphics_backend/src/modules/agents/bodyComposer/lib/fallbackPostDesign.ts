import type { ContentPlan } from "../../contentStrategist/schemas/contentPlan.schema";
import type { PostDesignSpec } from "../schemas/postDesignSpec.schema";
import { assemblePostDesignFromContentPlan } from "./assemblePostDesignFromContentPlan";

/** @deprecated Use assemblePostDesignFromContentPlan */
export function buildFallbackPostDesign(plan: ContentPlan): PostDesignSpec {
  return assemblePostDesignFromContentPlan(plan);
}
