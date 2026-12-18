'use client';

import { useTheme } from 'next-themes';
import type { ColorMode } from '@/lib/theme/brand';

/**
 * App shell color mode — shared storage key with main Naplinc frontend.
 */
export function useAppTheme() {
  const { theme, setTheme, resolvedTheme, systemTheme } = useTheme();

  const mode: ColorMode | undefined =
    resolvedTheme === 'dark' || resolvedTheme === 'light' ? resolvedTheme : undefined;

  return {
    mode,
    resolvedTheme,
    systemTheme,
    setMode: (next: ColorMode) => setTheme(next),
    toggleMode: () => setTheme(mode === 'dark' ? 'light' : 'dark'),
    isDark: mode === 'dark',
    isLight: mode === 'light',
  };
}
