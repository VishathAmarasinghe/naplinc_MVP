import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import { isAllowedIconPrefix } from "../../../agents/contentStrategist/services/iconsClient.service";
import type { ValidationError } from "../types";
import { walkLayoutTree } from "../lib/treeWalker";

export function validateIcons(
  root: LayoutNode,
  iconPrefix?: string | null
): ValidationError[] {
  const errors: ValidationError[] = [];
  const lock = iconPrefix ?? null;

  walkLayoutTree(
    root,
    {
      parentCols: root.subgrid?.columns ?? 12,
      parentRows: root.subgrid?.rows ?? 24,
      path: "",
      iconPrefix: lock,
    },
    (node, ctx) => {
      if (node.type !== "component") return;
      const comp = node.component as { kind?: string; icon?: { prefix?: string; name?: string } };
      if (comp?.kind !== "icon") return;

      const icon = comp.icon;
      if (!icon?.prefix || !icon?.name) {
        errors.push({
          code: "INVALID_ICON",
          path: ctx.path,
          message: "icon component requires prefix and name",
          severity: "critical",
        });
        return;
      }

      if (!isAllowedIconPrefix(icon.prefix)) {
        errors.push({
          code: "INVALID_ICON",
          path: ctx.path,
          message: `icon prefix "${icon.prefix}" is not allowed`,
          severity: "critical",
        });
      }

      if (lock && icon.prefix !== lock) {
        errors.push({
          code: "INVALID_ICON",
          path: ctx.path,
          message: `icon prefix "${icon.prefix}" must match lock "${lock}"`,
          severity: "critical",
        });
      }
    }
  );

  return errors;
}
