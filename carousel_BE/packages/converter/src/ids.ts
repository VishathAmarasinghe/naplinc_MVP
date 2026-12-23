export type IdGen = { next(prefix: 'n' | 'p' | 'i'): string; peek(): number };

/** One counter for every prefix (like Design.nextId); ids in `taken` are skipped. */
export function createIdGen(start: number, taken: Set<string> = new Set()): IdGen {
  let n = start;
  return {
    next(prefix) {
      while (taken.has(`${prefix}${n}`) || taken.has(`n${n}`) || taken.has(`p${n}`) || taken.has(`i${n}`)) n++;
      return `${prefix}${n++}`;
    },
    peek: () => n,
  };
}
