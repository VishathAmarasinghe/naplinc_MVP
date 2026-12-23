import { allIds, idNumber, type Design } from '@vb/schema';

/** Take the next free id with this prefix and advance `nextId` (mutates the draft). */
export function allocId(design: Design, prefix: 'n' | 'p' | 'i'): string {
  const id = `${prefix}${design.nextId}`;
  design.nextId += 1;
  return id;
}

export function maxIdNumber(design: Design): number {
  let max = 0;
  for (const id of allIds(design.pages)) {
    const n = idNumber(id);
    if (n !== null && n > max) max = n;
  }
  return max;
}

/** Keep `nextId` past every id in use; it never decreases. */
export function bumpNextId(design: Design): void {
  design.nextId = Math.max(design.nextId, maxIdNumber(design) + 1);
}
