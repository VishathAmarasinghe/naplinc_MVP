import type { DiagramSlotPayload, DiagramSubcardItem, DiagramType } from "./types";

const TONE_CYCLE = ["1", "2", "3", "4", "5", "6", "7"];

function parseNumeric(value: string | undefined): number {
  if (!value) return 0;
  const cleaned = value.replace(/[^0-9.-]/g, "");
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function enrichBarWidths(
  slots: DiagramSlotPayload,
  arrayKey: string
): DiagramSlotPayload {
  const items = slots[arrayKey];
  if (!Array.isArray(items) || items.length === 0) return slots;

  const maxValue = Math.max(
    ...items.map((item) => parseNumeric((item as DiagramSubcardItem).value)),
    1
  );

  const enriched = items.map((item, index) => {
    const record = item as DiagramSubcardItem;
    const value = parseNumeric(record.value);
    const barWidth = String(Math.round((value / maxValue) * 100));
    return {
      ...record,
      barWidth,
      tone: record.tone ?? TONE_CYCLE[index % TONE_CYCLE.length],
    };
  });

  return { ...slots, [arrayKey]: enriched };
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

function describeDonutSegment(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const startOuter = polarToCartesian(cx, cy, outerR, endAngle);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const startInner = polarToCartesian(cx, cy, innerR, endAngle);
  const endInner = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;

  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${endOuter.x} ${endOuter.y}`,
    `L ${endInner.x} ${endInner.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${startInner.x} ${startInner.y}`,
    "Z",
  ].join(" ");
}

function enrichDonutSegments(slots: DiagramSlotPayload): DiagramSlotPayload {
  const items = slots.items;
  if (!Array.isArray(items) || items.length === 0) return slots;

  const total = items.reduce(
    (sum, item) => sum + parseNumeric((item as DiagramSubcardItem).value),
    0
  );
  const safeTotal = total > 0 ? total : 1;

  let cursor = 0;
  const segments = items.map((item, index) => {
    const record = item as DiagramSubcardItem;
    const value = parseNumeric(record.value);
    const sweep = (value / safeTotal) * 360;
    const startAngle = cursor;
    const endAngle = cursor + sweep;
    cursor = endAngle;

    const pct = Math.round((value / safeTotal) * 100);
    return {
      ...record,
      pathD: describeDonutSegment(100, 100, 82, 52, startAngle, endAngle),
      pct: String(pct),
      tone: record.tone ?? TONE_CYCLE[index % TONE_CYCLE.length],
    };
  });

  const centerValue =
    typeof slots.centerValue === "string" && slots.centerValue.trim()
      ? slots.centerValue
      : `${Math.round(safeTotal)}`;

  return {
    ...slots,
    items: segments,
    centerValue,
    segments,
  };
}

/** Adds computed geometry fields before template rendering (bar widths, SVG paths). */
export function enrichDiagramSlots(
  diagramType: DiagramType,
  slots: DiagramSlotPayload
): DiagramSlotPayload {
  switch (diagramType) {
    case "bar_horizontal":
    case "progress_row":
      return enrichBarWidths(slots, "items");
    case "donut":
      return enrichDonutSegments(slots);
    default:
      return slots;
  }
}
