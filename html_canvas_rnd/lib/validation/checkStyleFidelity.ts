import type { SceneGraph } from "@/lib/sceneGraph/types";

const VALID_COLOR =
  /^(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|[a-zA-Z]+)$/i;

export function isValidCssColor(color: string): boolean {
  const c = color.trim();
  if (!c || c === "transparent") return true;
  if (VALID_COLOR.test(c)) return true;
  if (c.endsWith(")") && c.includes("(")) return true;
  return false;
}

export function checkSceneGraphStyleFidelity(graph: SceneGraph): {
  ok: boolean;
  issues: string[];
  warnings: string[];
} {
  const issues: string[] = [];
  const warnings: string[] = [];

  for (const node of graph.nodes) {
    if (node.fills) {
      for (const fill of node.fills) {
        if (fill.type === "solid" && !isValidCssColor(fill.color)) {
          issues.push(`Node "${node.id}" has invalid solid fill color: ${fill.color}`);
        }
        if (fill.type === "linear-gradient") {
          for (const stop of fill.stops) {
            if (!isValidCssColor(stop.color)) {
              issues.push(
                `Node "${node.id}" gradient stop has invalid color: ${stop.color}`
              );
            }
          }
        }
      }
    }

    if (node.effects) {
      for (const effect of node.effects) {
        if (effect.type === "shadow") {
          if (!isValidCssColor(effect.color)) {
            issues.push(
              `Node "${node.id}" shadow has invalid color: ${effect.color}`
            );
          }
          if (effect.color === "px" || effect.color.length < 3) {
            issues.push(`Node "${node.id}" shadow color looks corrupted`);
          }
        }
      }
    }

    if (node.type === "text") {
      const hasFill = Boolean(node.fills?.length);
      const hasHighlight = Boolean(node.style?.background);
      if (!node.content?.trim() && !hasFill && !hasHighlight) {
        issues.push(`Text node "${node.id}" has empty content`);
      }
      if (!node.style) {
        issues.push(`Text node "${node.id}" missing style`);
      }
      // lineHeight null means CSS "normal" — valid, not a fidelity issue (P3.1)
      const fontPrimary = node.style?.fontFamily
        .split(",")[0]
        ?.trim()
        .replace(/['"]/g, "")
        .toLowerCase();
      if (
        fontPrimary === "times" ||
        fontPrimary === "times new roman"
      ) {
        warnings.push(
          `Text node "${node.id}" uses fallback font "${node.style?.fontFamily}"`
        );
      }
    }
  }

  return { ok: issues.length === 0, issues, warnings };
}
