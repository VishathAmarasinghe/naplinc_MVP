'use client';

import { Box } from '@mui/material';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { getSettingsNavMeta } from './settingsNavConfig';
import { SettingsBreadcrumb } from './SettingsBreadcrumb';
import { SettingsSubNav } from './SettingsSubNav';
import { dashboardPagePaddingSx } from '@/constants/layout';

export function SettingsLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const meta = useMemo(() => getSettingsNavMeta(pathname), [pathname]);
  const currentLabel = meta?.currentLabel ?? 'General';

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        ...dashboardPagePaddingSx,
        overflow: 'hidden',
      }}
    >
      <SettingsBreadcrumb currentLabel={currentLabel} />
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'stretch',
          borderRadius: 1,
          overflow: 'hidden',
          boxShadow: 1,
          border: (theme) => `1px solid ${theme.palette.divider}`,
          backgroundColor: 'background.default',
        }}
      >
        <SettingsSubNav />
        <Box
          component="section"
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            overflow: 'auto',
            p: 3,
            backgroundColor: 'background.paper',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
