import { z } from "zod";
import { tool } from "langchain";
import {
  COMPONENT_SPECS,
  GRID_RULES_ROOT,
  GRID_RULES_SUBGRID,
  TEXT_ROLE_SPECS,
} from "../lib/knowledge";
import { getLayoutPatternSpec } from "../lib/knowledge/getLayoutPattern";

export function createGetComponentSpecTool() {
  return tool(
    async (args: { componentKind: string }) =>
      JSON.stringify({
        ok: true,
        spec: COMPONENT_SPECS[args.componentKind] ?? null,
      }),
    {
      name: "get_component_spec",
      description: "Return structural rules for a component kind (card, text, icon).",
      schema: z.object({
        componentKind: z.enum(["card", "text", "icon"]),
      }),
    }
  );
}

export function createGetTextRoleSpecTool() {
  return tool(
    async (args: { role: string }) =>
      JSON.stringify({
        ok: true,
        spec: TEXT_ROLE_SPECS[args.role] ?? null,
      }),
    {
      name: "get_text_role_spec",
      description: "Return typography and alignment rules for a text role.",
      schema: z.object({
        role: z.enum(["title", "subtitle", "body", "stat", "label", "caption"]),
      }),
    }
  );
}

export function createGetGridRulesTool() {
  return tool(
    async (args: { scope: "root" | "subgrid" }) =>
      JSON.stringify({
        ok: true,
        rules: args.scope === "root" ? GRID_RULES_ROOT : GRID_RULES_SUBGRID,
      }),
    {
      name: "get_grid_rules",
      description: "Return grid indexing and overlap rules for root canvas or section subgrid.",
      schema: z.object({
        scope: z.enum(["root", "subgrid"]),
      }),
    }
  );
}

export function createGetLayoutPatternTool() {
  return tool(
    async (args: { layoutPatternId: string }) => {
      const spec = getLayoutPatternSpec(args.layoutPatternId);
      return JSON.stringify({
        ok: Boolean(spec),
        layoutPatternId: args.layoutPatternId,
        spec,
      });
    },
    {
      name: "get_layout_pattern",
      description: "Return reference structure for a layoutPatternId (pattern-driven, not section-name driven).",
      schema: z.object({
        layoutPatternId: z.string().min(1),
      }),
    }
  );
}
