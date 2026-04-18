'use client';

import Box from '@mui/material/Box';

export function NaplincLogo({ size = 40 }: { size?: number }) {
  return (
    <Box
      component="img"
      src="/og-image.png"
      alt="Naplinc"
      sx={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
      }}
    />
  );
}
