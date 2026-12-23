import { isTransparentColor } from "@/lib/domSnapshot/parseCssValues";
import type { BoxVisualStyles } from "@/lib/domSnapshot/types";
import type { SceneFill } from "./types";

/** Parse simple linear-gradient(...) from computed background-image. */
export function parseLinearGradientFill(
  backgroundImage: string
): SceneFill | null {
  const match = backgroundImage.match(
    /linear-gradient\(\s*([^,]+)\s*,\s*(.+)\)\s*$/i
  );
  if (!match) return null;

  const anglePart = match[1].trim();
  const stopsPart = match[2];

  let angle = 180;
  if (anglePart.endsWith("deg")) {
    angle = parseFloat(anglePart) || 180;
  } else if (anglePart === "to bottom") {
    angle = 180;
  } else if (anglePart === "to top") {
    angle = 0;
  } else if (anglePart === "to right") {
    angle = 90;
  } else if (anglePart === "to left") {
    angle = 270;
  }

  const stops: { color: string; position: number }[] = [];
  const stopRegex =
    /(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8})\s+(\d+(?:\.\d+)?)%/gi;
  let stopMatch: RegExpExecArray | null;

  while ((stopMatch = stopRegex.exec(stopsPart)) !== null) {
    stops.push({
      color: stopMatch[1].trim(),
      position: parseFloat(stopMatch[2]) / 100,
    });
  }

  if (stops.length < 2) return null;

  return { type: "linear-gradient", angle, stops };
}

export function fillsFromBox(box: BoxVisualStyles): SceneFill[] {
  const fills: SceneFill[] = [];

  if (box.backgroundImage) {
    const gradient = parseLinearGradientFill(box.backgroundImage);
    if (gradient) {
      fills.push(gradient);
    } else {
      fills.push({ type: "raw-background-image", value: box.backgroundImage });
    }
  }

  if (!isTransparentColor(box.backgroundColor)) {
    fills.push({ type: "solid", color: box.backgroundColor });
  }

  return fills;
}
