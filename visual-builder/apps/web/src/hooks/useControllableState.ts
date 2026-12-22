import { useCallback, useRef, useState } from 'react';

/**
 * A value the parent may control (`prop`) or leave to the component (`defaultProp`); `onChange` hears every change. The
 * small part of Radix's useControllableState that the AI Elements components use, without the extra package.
 */
export function useControllableState<T>({ prop, defaultProp, onChange }: { prop?: T; defaultProp: T; onChange?: (v: T) => void }): [T, (v: T) => void] {
  const [own, setOwn] = useState<T>(defaultProp);
  const controlled = prop !== undefined;
  const value = controlled ? prop : own;
  const change = useRef(onChange);
  change.current = onChange;
  const set = useCallback((v: T) => {
    if (!controlled) setOwn(v);
    change.current?.(v);
  }, [controlled]);
  return [value, set];
}
