import type {
  ArrowDefinition,
  ConnectorRenderStyles,
  LineDefinition,
  LineDirection,
  NormalizedPoint,
} from "@/types/connectorStyles";

const INSET = 0.1;

const DIRECTION_ENDPOINTS: Record<
  LineDirection,
  { from: NormalizedPoint; to: NormalizedPoint }
> = {
  right: { from: { x: INSET, y: 0.5 }, to: { x: 1 - INSET, y: 0.5 } },
  left: { from: { x: 1 - INSET, y: 0.5 }, to: { x: INSET, y: 0.5 } },
  horizontal: { from: { x: INSET, y: 0.5 }, to: { x: 1 - INSET, y: 0.5 } },
  down: { from: { x: 0.5, y: INSET }, to: { x: 0.5, y: 1 - INSET } },
  up: { from: { x: 0.5, y: 1 - INSET }, to: { x: 0.5, y: INSET } },
  vertical: { from: { x: 0.5, y: INSET }, to: { x: 0.5, y: 1 - INSET } },
};

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function resolveEndpoints(
  def: LineDefinition,
  warnings: string[],
  nodeId: string
): { from: NormalizedPoint; to: NormalizedPoint } {
  if (def.from && def.to) {
    return {
      from: { x: clamp01(def.from.x), y: clamp01(def.from.y) },
      to: { x: clamp01(def.to.x), y: clamp01(def.to.y) },
    };
  }

  if (def.from && def.direction) {
    const preset = DIRECTION_ENDPOINTS[def.direction];
    return {
      from: { x: clamp01(def.from.x), y: clamp01(def.from.y) },
      to: preset.to,
    };
  }

  if (def.direction) {
    return DIRECTION_ENDPOINTS[def.direction];
  }

  warnings.push(
    `${nodeId}: line/arrow needs direction or both from and to — defaulting to horizontal`
  );
  return DIRECTION_ENDPOINTS.horizontal;
}

function toLocalPx(
  point: NormalizedPoint,
  width: number,
  height: number
): { x: number; y: number } {
  return { x: point.x * width, y: point.y * height };
}

function resolveHeadSize(def: ArrowDefinition, strokeWidth: number): number {
  return Math.max(strokeWidth * 4, def.headSize ?? strokeWidth * 5, 8);
}

export function resolveLineRenderStyles(
  def: LineDefinition,
  bbox: { width: number; height: number },
  nodeId: string,
  warnings: string[]
): ConnectorRenderStyles {
  const { from, to } = resolveEndpoints(def, warnings, nodeId);
  const p1 = toLocalPx(from, bbox.width, bbox.height);
  const p2 = toLocalPx(to, bbox.width, bbox.height);
  const strokeWidth = Math.max(1, def.stroke.width);

  return {
    connectorKind: "line",
    x1: p1.x,
    y1: p1.y,
    x2: p2.x,
    y2: p2.y,
    stroke: { color: def.stroke.color, width: strokeWidth },
    dashArray: def.dash?.length ? def.dash.join(" ") : undefined,
    headSize: strokeWidth * 4,
  };
}

export function resolveArrowRenderStyles(
  def: ArrowDefinition,
  bbox: { width: number; height: number },
  nodeId: string,
  warnings: string[]
): ConnectorRenderStyles {
  const base = resolveLineRenderStyles(def, bbox, nodeId, warnings);
  return {
    ...base,
    connectorKind: "arrow",
    head: def.head ?? "triangle",
    headSize: resolveHeadSize(def, base.stroke.width),
  };
}
