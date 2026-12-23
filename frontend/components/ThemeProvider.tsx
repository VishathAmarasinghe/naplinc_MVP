'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { ThemeProvider as MuiThemeProvider } from '@mui/material/styles';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createAppTheme } from '../theme';

export type ColorMode = 'light' | 'dark';

const STORAGE_KEY = 'naplinc-color-mode';

const subscribeNoop = () => () => {};

/** Light / dark mode. Reads as `light` until hydration so server and client markup match. */
export function useColorMode() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = React.useSyncExternalStore(subscribeNoop, () => true, () => false);
  const mode: ColorMode = hydrated && resolvedTheme === 'dark' ? 'dark' : 'light';

  const setMode = React.useCallback((next: ColorMode) => setTheme(next), [setTheme]);
  const toggleColorMode = React.useCallback(
    () => setTheme(mode === 'light' ? 'dark' : 'light'),
    [mode, setTheme]
  );

  return { mode, setMode, toggleColorMode };
}

/** Temporary: themes the screens that still use MUI. Removed once the migration is done. */
function LegacyMuiTheme({ children }: { children: React.ReactNode }) {
  const { mode } = useColorMode();
  const theme = React.useMemo(() => createAppTheme(mode), [mode]);
  return <MuiThemeProvider theme={theme}>{children}</MuiThemeProvider>;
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
      <TooltipProvider>
        <LegacyMuiTheme>{children}</LegacyMuiTheme>
      </TooltipProvider>
    </NextThemesProvider>
  );
}
