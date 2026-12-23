import type { SceneEffect } from "./types";

/**
 * Parse first box-shadow layer from computed CSS.
 * Handles both `x y blur spread color` and `color x y blur spread` (Chrome computed).
 */
export function parseBoxShadow(boxShadow: string): SceneEffect | null {
  if (!boxShadow || boxShadow === "none") return null;

  const first = boxShadow.split(/,(?![^(]*\))/)[0]?.trim();
  if (!first) return null;

  const cleaned = first.replace(/^inset\s+/i, "").trim();

  const colorMatch = cleaned.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/i);
  if (!colorMatch) return null;

  const color = colorMatch[0];
  const withoutColor = cleaned.replace(color, "").trim();
  const nums =
    withoutColor.match(/-?\d+(?:\.\d+)?(?=px)/g)?.map((s) => parseFloat(s)) ??
    [];

  const x = nums[0] ?? 0;
  const y = nums[1] ?? 0;
  const blur = nums[2] ?? 0;
  const spread = nums[3] ?? 0;

  return { type: "shadow", x, y, blur, spread, color };
}
