import { z } from "zod";
import { strategistHandoffSchema } from "../../contentStrategist/schemas/strategistHandoff.schema";

export const layoutCompilerRunInputSchema = z.object({
  handoff: strategistHandoffSchema,
});

export type LayoutCompilerRunInput = z.infer<typeof layoutCompilerRunInputSchema>;
