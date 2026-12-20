import type { ConceptCard } from '../api.ts';

/**
 * The picker's line about how a concept got ready (SYSTEM-CHANGES §6): nothing for a first draft that passed, the fix
 * rounds it took, the smart-block fallback, or that it still needs fixes. Null while the status is unknown.
 */
export function conceptStatusLine(c: Pick<ConceptCard, 'status' | 'rounds'>): string | null {
  const n = c.rounds ?? 0;
  switch (c.status) {
    case 'ready_after_fix': return `Fixed in ${n} round${n === 1 ? '' : 's'}`;
    case 'fallback': return 'Simplified to a smart block';
    case 'needs_fix': return 'Needs fixes';
    default: return null;
  }
}
