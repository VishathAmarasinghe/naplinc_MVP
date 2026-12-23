import { z } from "zod";
import { tool } from "langchain";
import type { SectionCompilerAgentDeps } from "../agent/sectionCompilerToolContext";

export function createGetSectionTaskTool(deps: SectionCompilerAgentDeps) {
  return tool(
    async () => {
      const { payload } = deps.toolContext;
      return JSON.stringify({
        ok: true,
        partId: payload.partId,
        sectionId: payload.sectionId,
        layoutPatternId: payload.layoutPatternId,
        subgrid: payload.subgrid,
        rootPlacement: payload.rootPlacement,
        nestedZones: payload.nestedZones,
        blocks: payload.blocks,
        designIntent: payload.designIntent,
        icons: payload.icons,
        retryErrors: payload.retryErrors ?? [],
        rules: [
          "Section id and band ids come from upstream LLM — do not rename or invent new root sections.",
          "Do not rewrite copy from semantic blocks.",
          "Place nodes inside the assigned subgrid only.",
        ],
      });
    },
    {
      name: "get_section_task",
      description: "Mandatory first step. Returns the section compile task, blocks, subgrid, and constraints.",
      schema: z.object({}),
    }
  );
}
