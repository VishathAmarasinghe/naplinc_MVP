'use client';

import { Box, Button, Typography, alpha, useTheme } from '@mui/material';
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded';

export type ConversationReadyBarProps = {
  generationReady: boolean;
  readinessScore: number;
  disabled?: boolean;
  onGenerateDraft: () => void;
};

export function ConversationReadyBar({
  generationReady,
  readinessScore,
  disabled,
  onGenerateDraft,
}: ConversationReadyBarProps) {
  const theme = useTheme();

  return (
    <Box
      sx={{
        px: { xs: 2, sm: 3 },
        py: 1.5,
        borderTop: `1px solid ${theme.palette.divider}`,
        bgcolor: generationReady
          ? alpha(theme.palette.success.main, 0.06)
          : alpha(theme.palette.background.paper, 0.9),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        flexWrap: 'wrap',
      }}
    >
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.5, flex: 1, minWidth: 200 }}>
        {generationReady
          ? 'Nappy has enough context to draft a strong post.'
          : `Keep chatting — context is at ${Math.round(readinessScore * 100)}%. Draft unlocks when your idea is clear enough.`}
      </Typography>
      <Button
        variant="contained"
        size="medium"
        startIcon={<AutoFixHighRoundedIcon />}
        disabled={!generationReady || disabled}
        onClick={onGenerateDraft}
        sx={{ textTransform: 'none', fontWeight: 600, flexShrink: 0 }}
      >
        Generate draft
      </Button>
    </Box>
  );
}
