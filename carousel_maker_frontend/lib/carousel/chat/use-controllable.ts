'use client';

import { useCallback, useState } from 'react';

/** A value the parent may control (`prop`) or leave to the component (`defaultProp`); `onChange` hears every change. */
export function useControllableState<T>({ prop, defaultProp, onChange }: { prop?: T; defaultProp: T; onChange?: (v: T) => void }): [T, (v: T) => void] {
  const [own, setOwn] = useState<T>(defaultProp);
  const controlled = prop !== undefined;
  const set = useCallback((v: T) => { if (!controlled) setOwn(v); onChange?.(v); }, [controlled, onChange]);
  return [controlled ? prop : own, set];
}
