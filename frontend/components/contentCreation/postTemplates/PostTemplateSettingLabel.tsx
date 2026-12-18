'use client';

import { Typography } from '@mui/material';

/** Same label style as `TextPostGenerationView` SettingLabel. */
export function PostTemplateSettingLabel({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      variant="subtitle2"
      sx={{ fontWeight: 500, color: 'text.secondary', mb: 1.25, textAlign: 'left' }}
    >
      {children}
    </Typography>
  );
}
