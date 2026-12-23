export type RowSpanEntry = { sectionId: string; rowSpan: number };

function minForIndex(index: number, total: number): number {
  if (index === 0) return 6;
  if (index === total - 1) return 4;
  return 4;
}

export function normalizeRowBudget(
  entries: RowSpanEntry[],
  totalSections = entries.length,
  maxRows = 24
): RowSpanEntry[] {
  const sum = entries.reduce((s, e) => s + e.rowSpan, 0);
  if (sum <= maxRows) return entries;

  const scaled = entries.map((e, index) => ({
    sectionId: e.sectionId,
    rowSpan: Math.max(
      minForIndex(index, totalSections),
      Math.floor((e.rowSpan / sum) * maxRows)
    ),
  }));

  let scaledSum = scaled.reduce((s, e) => s + e.rowSpan, 0);
  let idx = 0;
  while (scaledSum > maxRows && idx < scaled.length * 4) {
    const entry = scaled[idx % scaled.length]!;
    const min = minForIndex(idx % scaled.length, totalSections);
    if (entry.rowSpan > min) {
      entry.rowSpan -= 1;
      scaledSum -= 1;
    }
    idx += 1;
  }

  if (scaledSum > maxRows) {
    const excess = scaledSum - maxRows;
    const largest = scaled.reduce((a, b) => (b.rowSpan > a.rowSpan ? b : a));
    const largestIdx = scaled.indexOf(largest);
    largest.rowSpan = Math.max(
      minForIndex(largestIdx, totalSections),
      largest.rowSpan - excess
    );
  }

  return scaled;
}
