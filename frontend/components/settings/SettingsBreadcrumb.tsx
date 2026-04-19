'use client';

import { Box, Typography } from '@mui/material';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';

export interface SettingsBreadcrumbProps {
  currentLabel: string;
}

/**
 * Settings page heading: primary title "Settings" with a compact current-section label (e.g. My Profile).
 */
export function SettingsBreadcrumb({ currentLabel }: SettingsBreadcrumbProps) {
  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        columnGap: 1.5,
        rowGap: 0.5,
        mb: 3,
      }}
    >
      <Typography
        component="h1"
        variant="h4"
        sx={{
          fontWeight: 700,
          fontSize: { xs: '1.5rem', sm: '2rem' },
          lineHeight: 1.2,
          color: 'text.primary',
        }}
      >
        Settings
      </Typography>
      <Box
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          minWidth: 0,
        }}
        aria-current="page"
      >
        <NavigateNextIcon sx={{ fontSize: 18, color: 'text.secondary', flexShrink: 0 }} />
        <Typography
          sx={{
            fontSize: '0.875rem',
            fontWeight: 500,
            color: 'text.secondary',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {currentLabel}
        </Typography>
      </Box>
    </Box>
  );
}
