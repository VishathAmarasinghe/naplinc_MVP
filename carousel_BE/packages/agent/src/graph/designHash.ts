import { createHash } from 'node:crypto';
import type { Design } from '@vb/schema';

/** JSON with sorted keys and no undefined values, so a design read from a file and one from the checkpoint compare equal. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => stable(x ?? null)).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/**
 * A design's fingerprint. The concept preview carries it and "Use this" sends it back, so the run saves the design the
 * user looked at or nothing (SYSTEM-CHANGES §10).
 */
export const designHash = (d: Design): string => createHash('sha256').update(stable(d)).digest('hex');
