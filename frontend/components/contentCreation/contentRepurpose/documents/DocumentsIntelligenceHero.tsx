'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Chip,
  Stack,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import ChatBubbleOutlineOutlinedIcon from '@mui/icons-material/ChatBubbleOutlineOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import type { DocumentUnderstanding } from './documentsTypes';

export type DocumentsIntelligenceHeroProps = {
  understanding: DocumentUnderstanding;
  fileCount: number;
  onScrollToBrief: () => void;
  onScrollToChat: () => void;
  onViewDocuments: () => void;
};

export function DocumentsIntelligenceHero({
  understanding,
  fileCount,
  onScrollToBrief,
  onScrollToChat,
  onViewDocuments,
}: DocumentsIntelligenceHeroProps) {
  const theme = useTheme();

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 1.5,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Chip
        size="small"
        icon={
          <Box
            sx={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              bgcolor: 'success.main',
            }}
          />
        }
        label="AI understanding completed"
        sx={{
          mb: 1.5,
          height: 24,
          fontWeight: 600,
          fontSize: '0.7rem',
          bgcolor: alpha(theme.palette.success.main, 0.12),
          color: 'success.dark',
          border: `1px solid ${alpha(theme.palette.success.main, 0.35)}`,
          '& .MuiChip-icon': { ml: 0.75, mr: -0.25 },
        }}
      />

      <Typography
        variant="h5"
        component="h2"
        fontWeight={700}
        sx={{ letterSpacing: '-0.02em', lineHeight: 1.25, mb: 1 }}
      >
        Turn research documents into strategic LinkedIn content
      </Typography>

      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65, mb: 2, maxWidth: 640 }}>
        {understanding.summary}
      </Typography>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap" useFlexGap>
        <Button
          variant="contained"
          size="small"
          startIcon={<AutoAwesomeOutlinedIcon />}
          onClick={onScrollToBrief}
          sx={{ textTransform: 'none' }}
        >
          Build post brief
        </Button>
        <Button
          variant="outlined"
          size="small"
          startIcon={<DescriptionOutlinedIcon />}
          onClick={onViewDocuments}
          sx={{ textTransform: 'none' }}
        >
          View source documents ({fileCount})
        </Button>
        <Button
          variant="outlined"
          size="small"
          startIcon={<ChatBubbleOutlineOutlinedIcon />}
          onClick={onScrollToChat}
          sx={{ textTransform: 'none' }}
        >
          Chat with your documents
        </Button>
      </Stack>
    </Box>
  );
}
