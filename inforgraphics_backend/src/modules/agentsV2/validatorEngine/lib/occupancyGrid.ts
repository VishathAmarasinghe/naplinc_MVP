export type GridPlacement = {
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
};

export function placementEnd(p: GridPlacement): { colEnd: number; rowEnd: number } {
  return {
    colEnd: p.colStart + p.colSpan - 1,
    rowEnd: p.rowStart + p.rowSpan - 1,
  };
}

export function placementsOverlap(a: GridPlacement, b: GridPlacement): boolean {
  const ae = placementEnd(a);
  const be = placementEnd(b);
  return (
    a.colStart <= be.colEnd &&
    b.colStart <= ae.colEnd &&
    a.rowStart <= be.rowEnd &&
    b.rowStart <= ae.rowEnd
  );
}

export class OccupancyGrid {
  private readonly occupied = new Map<string, string>();

  constructor(
    private readonly cols: number,
    private readonly rows: number
  ) {}

  private key(row: number, col: number): string {
    return `${row},${col}`;
  }

  canPlace(placement: GridPlacement, nodeId: string): { ok: boolean; conflictWith?: string } {
    const { colEnd, rowEnd } = placementEnd(placement);
    for (let r = placement.rowStart; r <= rowEnd; r += 1) {
      for (let c = placement.colStart; c <= colEnd; c += 1) {
        if (r < 1 || c < 1 || r > this.rows || c > this.cols) continue;
        const existing = this.occupied.get(this.key(r, c));
        if (existing && existing !== nodeId) {
          return { ok: false, conflictWith: existing };
        }
      }
    }
    return { ok: true };
  }

  place(placement: GridPlacement, nodeId: string): void {
    const { colEnd, rowEnd } = placementEnd(placement);
    for (let r = placement.rowStart; r <= rowEnd; r += 1) {
      for (let c = placement.colStart; c <= colEnd; c += 1) {
        if (r >= 1 && c >= 1 && r <= this.rows && c <= this.cols) {
          this.occupied.set(this.key(r, c), nodeId);
        }
      }
    }
  }
}
