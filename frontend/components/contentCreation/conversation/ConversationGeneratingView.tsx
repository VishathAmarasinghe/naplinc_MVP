'use client';

import { Box, Stack, alpha, useTheme } from '@mui/material';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { useNaplincAiTokenScope } from './useNaplincAiTokenScope';

export function ConversationGeneratingView() {
  const theme = useTheme();
  const tokenScope = useNaplincAiTokenScope();

  return (
    <Box
      className={tokenScope}
      sx={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 4,
        bgcolor: alpha(theme.palette.background.default, 0.5),
      }}
    >
      <Stack spacing={2} alignItems="center" sx={{ maxWidth: 360, textAlign: 'center' }}>
        <Loader size={40} />
        <Shimmer className="text-base font-semibold">Writing your LinkedIn draft…</Shimmer>
        <p className="m-0 text-center text-sm text-muted-foreground leading-relaxed">
          Turning your conversation into a polished post with hook, structure, and a clear takeaway.
        </p>
      </Stack>
    </Box>
  );
}
