import { useSyncExternalStore } from 'react';
import { useUi } from '../ui.ts';

const WIDE = '(min-width: 1280px)';
const watch = (fn: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); };

/** Whether the panel beside the icons is open: what the user said, else whether the window has room beside the page. */
export function useLeftOpen(): boolean {
  const wide = useSyncExternalStore(watch, () => window.matchMedia(WIDE).matches, () => true);
  return useUi((s) => s.left) ?? wide;
}
