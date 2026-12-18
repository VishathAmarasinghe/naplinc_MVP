'use client';

import { Box, Chip, Typography, alpha, useTheme } from '@mui/material';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import { IDEATION_CHAT_PRODUCT } from './conversationConstants';

export type ConversationHeaderProps = {
  readinessScore: number;
  generationReady: boolean;
};

export function ConversationHeader({ readinessScore, generationReady }: ConversationHeaderProps) {
  const theme = useTheme();
  const pct = Math.round(readinessScore * 100);

  return (
    <Box
      sx={{
        px: { xs: 2, sm: 3 },
        py: 2,
        borderBottom: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.background.paper, 0.8),
        backdropFilter: 'blur(8px)',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            color: 'primary.main',
            flexShrink: 0,
          }}
        >
          <ChatBubbleOutlineRoundedIcon fontSize="small" />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" sx={{ fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.3 }}>
            {IDEATION_CHAT_PRODUCT.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, lineHeight: 1.55 }}>
            {IDEATION_CHAT_PRODUCT.tagline}
          </Typography>
        </Box>
        <Chip
          size="small"
          label={generationReady ? 'Ready to draft' : `${pct}% context`}
          color={generationReady ? 'success' : 'default'}
          variant={generationReady ? 'filled' : 'outlined'}
          sx={{ fontWeight: 500, flexShrink: 0 }}
        />
      </Box>
    </Box>
  );
}
