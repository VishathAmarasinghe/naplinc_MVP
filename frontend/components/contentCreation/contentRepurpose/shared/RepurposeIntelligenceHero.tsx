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
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined';
import type { DocumentUnderstanding } from '../documents/documentsTypes';

export type RepurposeIntelligenceSource = 'documents' | 'web' | 'notes';

const HERO_COPY: Record<
  RepurposeIntelligenceSource,
  {
    headline: string;
    viewSourcesLabel: (count: number) => string;
    chatLabel: string;
  }
> = {
  documents: {
    headline: 'Turn research documents into strategic LinkedIn content',
    viewSourcesLabel: (n) => `View source documents (${n})`,
    chatLabel: 'Chat with your documents',
  },
  web: {
    headline: 'Turn web content into strategic LinkedIn posts',
    viewSourcesLabel: (n) => `View source pages (${n})`,
    chatLabel: 'Chat with your pages',
  },
  notes: {
    headline: 'Turn rough notes into strategic LinkedIn posts',
    viewSourcesLabel: (n) => `View source notes (${n})`,
    chatLabel: 'Chat with your notes',
  },
};

export type RepurposeIntelligenceHeroProps = {
  sourceType: RepurposeIntelligenceSource;
  understanding: DocumentUnderstanding;
  sourceCount: number;
  onScrollToBrief: () => void;
  onScrollToChat: () => void;
  onViewSources: () => void;
};

export function RepurposeIntelligenceHero({
  sourceType,
  understanding,
  sourceCount,
  onScrollToBrief,
  onScrollToChat,
  onViewSources,
}: RepurposeIntelligenceHeroProps) {
  const theme = useTheme();
  const copy = HERO_COPY[sourceType];
  const SourceIcon =
    sourceType === 'web'
      ? LanguageOutlinedIcon
      : sourceType === 'notes'
        ? StickyNote2OutlinedIcon
        : DescriptionOutlinedIcon;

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
        {copy.headline}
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
          startIcon={<SourceIcon />}
          onClick={onViewSources}
          sx={{ textTransform: 'none' }}
        >
          {copy.viewSourcesLabel(sourceCount)}
        </Button>
        <Button
          variant="outlined"
          size="small"
          startIcon={<ChatBubbleOutlineOutlinedIcon />}
          onClick={onScrollToChat}
          sx={{ textTransform: 'none' }}
        >
          {copy.chatLabel}
        </Button>
      </Stack>
    </Box>
  );
}
