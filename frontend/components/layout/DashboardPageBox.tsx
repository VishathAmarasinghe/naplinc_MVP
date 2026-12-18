'use client';

import { Box, type BoxProps } from '@mui/material';
import { dashboardPagePaddingSx } from '@/constants/layout';

export type DashboardPageBoxProps = BoxProps & {
  /** When true, removes standard dashboard padding (immersive / full-bleed flows). */
  immersive?: boolean;
};

/**
 * Standard scrollable page container for dashboard routes using ContentHeader.
 */
export function DashboardPageBox({ immersive = false, children, sx, ...props }: DashboardPageBoxProps) {
  return (
    <Box
      sx={[
        {
          flexGrow: 1,
          overflow: 'auto',
          boxSizing: 'border-box',
          ...(immersive ? { p: 0 } : dashboardPagePaddingSx),
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
      {...props}
    >
      {children}
    </Box>
  );
}
