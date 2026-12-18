'use client';

import { useTheme } from '@mui/material/styles';
import { cn } from '@/lib/utils';

/** Tailwind/shadcn token scope aligned with MUI ThemeProvider (not OS `prefers-color-scheme` alone). */
export function useNaplincAiTokenScope(extra?: string) {
  const mode = useTheme().palette.mode;
  const scope =
    mode === 'dark' ? 'naplinc-agent2-stream-tokens-dark' : 'naplinc-agent2-stream-tokens-light';
  return cn(scope, 'text-foreground', extra);
}
