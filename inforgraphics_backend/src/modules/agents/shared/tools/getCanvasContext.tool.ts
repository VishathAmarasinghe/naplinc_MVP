import { z } from "zod";
import { tool } from "langchain";
import {
  getAgentCanvasContext,
  parseCanvasPreset,
} from "../../../../config/agentCanvasContext";
import { canvasPresetSchema } from "../../../../types/canvas";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";

export const getCanvasContextInputSchema = z.object({
  preset: canvasPresetSchema
    .optional()
    .describe("Canvas preset: linkedin_1_1 (1080×1080) or linkedin_4_5 (1080×1350)."),
});

export type GetCanvasContextInput = z.infer<typeof getCanvasContextInputSchema>;

export function executeGetCanvasContext(raw: unknown) {
  const input = unwrapToolArgs<GetCanvasContextInput>(raw);
  const preset = parseCanvasPreset(input.preset);
  return getAgentCanvasContext(preset);
}

export function createGetCanvasContextTool() {
  return tool(
    async (args: GetCanvasContextInput) => {
      return JSON.stringify(executeGetCanvasContext(args));
    },
    {
      name: "get_canvas_context",
      description:
        "Return fixed canvas size, safe padding, and header/body/footer band model for the HTML iframe editor. Call at the start of layout work.",
      schema: getCanvasContextInputSchema,
    }
  );
}
