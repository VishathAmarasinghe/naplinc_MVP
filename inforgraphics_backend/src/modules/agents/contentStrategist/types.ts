import type { z } from "zod";
import type { BriefRouteResult } from "./lib/briefRouter";
import type { contentPlanSchema } from "./schemas/contentPlan.schema";
import type {
  strategistHandoffSchema,
  userBriefSchema,
} from "./schemas/strategistHandoff.schema";

export type UserBrief = z.infer<typeof userBriefSchema>;
export type StrategistHandoff = z.infer<typeof strategistHandoffSchema>;
export type ContentPlan = z.infer<typeof contentPlanSchema>;

export type ContentStrategistRunContext = {
  userBrief: UserBrief | null;
  briefRoute: BriefRouteResult | null;
  designSeed: string;
  selectedColorPresetId: string | null;
  selectedColorPresetName: string | null;
  selectedFontComboId: string | null;
  selectedFontComboLabel: string | null;
  finalizedContentPlan: ContentPlan | null;
  finalizedHandoff: StrategistHandoff | null;
  finalizeAttempts: number;
};

export const MAX_FINALIZE_ATTEMPTS = 3;

export function createEmptyRunContext(userBrief?: UserBrief): ContentStrategistRunContext {
  return {
    userBrief: userBrief ?? null,
    briefRoute: null,
    designSeed: "default",
    selectedColorPresetId: null,
    selectedColorPresetName: null,
    selectedFontComboId: null,
    selectedFontComboLabel: null,
    finalizedContentPlan: null,
    finalizedHandoff: null,
    finalizeAttempts: 0,
  };
}
