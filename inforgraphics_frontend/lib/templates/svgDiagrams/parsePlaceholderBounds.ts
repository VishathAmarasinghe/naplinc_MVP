import type {
  PlaceholderBounds,
  SvgDiagramCompanionMeta,
} from "./types";

type ParsedTransform = {
  x: number;
  y: number;
};

export function parseTransform(transform?: string): ParsedTransform {
  if (!transform) return { x: 0, y: 0 };

  const translate = transform.match(
    /translate\(\s*([-\d.]+)\s*,?\s*([-\d.]+)\s*\)/i
  );
  if (translate) {
    return {
      x: parseFloat(translate[1]),
      y: parseFloat(translate[2]),
    };
  }

  const matrix = transform.match(
    /matrix\(\s*([-\d.e]+)\s*,\s*([-\d.e]+)\s*,\s*([-\d.e]+)\s*,\s*([-\d.e]+)\s*,\s*([-\d.e]+)\s*,\s*([-\d.e]+)\s*\)/i
  );
  if (matrix) {
    return {
      x: parseFloat(matrix[5]),
      y: parseFloat(matrix[6]),
    };
  }

  return { x: 0, y: 0 };
}

function shapeById(meta: SvgDiagramCompanionMeta): Map<string, { width: number; height: number; transform?: string }> {
  const map = new Map<string, { width: number; height: number; transform?: string }>();
  for (const rect of meta.shapes?.rect ?? []) {
    map.set(rect.id, {
      width: parseFloat(rect.width || "0") || 0,
      height: parseFloat(rect.height || "0") || 0,
      transform: rect.transform,
    });
  }
  return map;
}

function classifyPlaceholderKey(key: string): PlaceholderBounds["kind"] {
  if (key.startsWith("icon_")) return "icon";
  if (
    key.includes("text") ||
    key.includes("title") ||
    key.includes("label") ||
    key.includes("quadrant")
  ) {
    return "text";
  }
  return "unknown";
}

export function parsePlaceholderBounds(
  meta: SvgDiagramCompanionMeta
): PlaceholderBounds[] {
  const shapes = shapeById(meta);
  const placeholders = meta.placeholders ?? {};
  const bounds: PlaceholderBounds[] = [];

  for (const [key, selector] of Object.entries(placeholders)) {
    const elementId = selector.replace(/^#/, "");
    const shape = shapes.get(elementId);
    if (!shape) continue;

    const { x, y } = parseTransform(shape.transform);
    bounds.push({
      key,
      elementId,
      x,
      y,
      width: shape.width,
      height: shape.height,
      kind: classifyPlaceholderKey(key),
    });
  }

  return bounds.sort((a, b) => a.y - b.y || a.x - b.x);
}
