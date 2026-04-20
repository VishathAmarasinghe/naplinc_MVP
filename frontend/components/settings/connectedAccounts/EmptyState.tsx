'use client';

import { Box, Paper, Stack, Typography } from '@mui/material';

interface EmptyStateProps {
  title: string;
  description: string;
}

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
      <Stack
        alignItems="center"
        sx={{
          px: { xs: 2, sm: 4 },
          py: { xs: 4, sm: 5 },
          textAlign: 'center',
        }}
      >
        <Box
          component="img"
          src="/emptyImage.png"
          alt=""
          sx={{
            width: 'min(100%, 280px)',
            maxHeight: { xs: 180, sm: 200 },
            objectFit: 'contain',
            display: 'block',
            mb: 3,
          }}
        />
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1, color: 'text.primary', maxWidth: 420 }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 440, lineHeight: 1.6 }}>
          {description}
        </Typography>
</Stack>
  );
}
