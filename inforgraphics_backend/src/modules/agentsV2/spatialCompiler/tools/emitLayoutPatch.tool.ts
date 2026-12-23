import { z } from "zod";
import { tool } from "langchain";
import type { SectionCompilerAgentDeps } from "../agent/sectionCompilerToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { layoutPatchSchema } from "../../patchEngine/schemas/layoutPatch.schema";

export const emitLayoutPatchInputSchema = z.object({
  patch: layoutPatchSchema,
});

export function createEmitLayoutPatchTool(deps: SectionCompilerAgentDeps) {
  return tool(
    async (args: z.infer<typeof emitLayoutPatchInputSchema>) => {
      const input = unwrapToolArgs<z.infer<typeof emitLayoutPatchInputSchema>>(args);
      deps.toolContext.pendingPatches.push(input.patch);
      deps.toolContext.emit?.({
        type: "layout.patch",
        patch: input.patch,
      });
      return JSON.stringify({ ok: true, op: input.patch.op });
    },
    {
      name: "emit_layout_patch",
      description: "Stream an incremental layout patch for this section (optional).",
      schema: emitLayoutPatchInputSchema,
    }
  );
}
