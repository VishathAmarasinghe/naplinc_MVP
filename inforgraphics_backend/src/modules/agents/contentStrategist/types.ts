import type { z } from "zod";
import type {
  strategistHandoffSchema,
  userBriefSchema,
} from "./schemas/strategistHandoff.schema";

export type UserBrief = z.infer<typeof userBriefSchema>;
export type StrategistHandoff = z.infer<typeof strategistHandoffSchema>;

export type ContentStrategistRunContext = {
  selectedColorPresetId: string | null;
  selectedColorPresetName: string | null;
  selectedFontComboId: string | null;
  selectedFontComboLabel: string | null;
  finalizedHandoff: StrategistHandoff | null;
  finalizeAttempts: number;
};

export const MAX_FINALIZE_ATTEMPTS = 3;

export function createEmptyRunContext(): ContentStrategistRunContext {
  return {
    selectedColorPresetId: null,
    selectedColorPresetName: null,
    selectedFontComboId: null,
    selectedFontComboLabel: null,
    finalizedHandoff: null,
    finalizeAttempts: 0,
  };
}
