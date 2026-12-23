'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { TooltipProvider } from '@/components/ui/tooltip';

export type ColorMode = 'light' | 'dark';

const STORAGE_KEY = 'naplinc-color-mode';

const subscribeNoop = () => () => {};

/** Light / dark mode. Reads as `light` until hydration so server and client markup match. */
export function useColorMode() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const mode: ColorMode = hydrated && resolvedTheme === 'dark' ? 'dark' : 'light';

  const setMode = React.useCallback((next: ColorMode) => setTheme(next), [setTheme]);
  const toggleColorMode = React.useCallback(
    () => setTheme(mode === 'light' ? 'dark' : 'light'),
    [mode, setTheme],
  );

  return { mode, setMode, toggleColorMode };
}

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      storageKey={STORAGE_KEY}
      disableTransitionOnChange
    >
      <TooltipProvider>{children}</TooltipProvider>
    </NextThemesProvider>
  );
}
