'use client';

import * as React from 'react';
import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import type { DocumentGenerateSettings, PostBrief } from './documentsTypes';
import { DocumentsGeneratePanel } from './DocumentsGeneratePanel';

export type DocumentsGenerateStepProps = {
  brief: PostBrief;
  instruction: string;
  intent: string;
  settings: DocumentGenerateSettings;
  onBack: () => void;
  onInstructionChange: (value: string) => void;
  onIntentChange: (value: string) => void;
  onSettingsChange: (settings: DocumentGenerateSettings) => void;
  onGenerate: () => void;
  fullscreen?: boolean;
  backLabel?: string;
  pageSubtitle?: string;
};

export function DocumentsGenerateStep({
  brief,
  instruction,
  intent,
  settings,
  onBack,
  onInstructionChange,
  onIntentChange,
  onSettingsChange,
  onGenerate,
  fullscreen = false,
  backLabel = 'Back to document intelligence',
  pageSubtitle = 'Your post brief is on the left. Adjust settings on the right, then generate.',
}: DocumentsGenerateStepProps) {
  return (
    <Box
      sx={
        fullscreen
          ? {
              width: '100%',
              maxWidth: '100%',
              display: 'block',
              p: { xs: 2, sm: 3 },
              pb: { xs: 4, sm: 5 },
              boxSizing: 'border-box',
            }
          : {
              width: '100%',
              maxWidth: { xs: '100%', md: 'min(1180px, calc(100vw - 160px))' },
              mx: { xs: 0, lg: 'auto' },
            }
      }
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{ mb: fullscreen ? 2 : 2, flexShrink: 0 }}
      >
        {fullscreen ? (
          <IconButton size="small" aria-label={backLabel} onClick={onBack}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={onBack}
            sx={{ textTransform: 'none', px: fullscreen ? 0 : undefined }}
          >
            {backLabel}
          </Button>
        )}
      </Stack>

      <Typography
        variant={fullscreen ? 'subtitle1' : 'h5'}
        component="h1"
        fontWeight={600}
        sx={{ letterSpacing: '-0.02em', mb: 0.5 }}
      >
        Generate LinkedIn post
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3, lineHeight: 1.65 }}>
        {pageSubtitle}
      </Typography>

      <DocumentsGeneratePanel
        brief={brief}
        instruction={instruction}
        intent={intent}
        settings={settings}
        onInstructionChange={onInstructionChange}
        onIntentChange={onIntentChange}
        onSettingsChange={onSettingsChange}
        onGenerate={onGenerate}
        splitLayout={fullscreen}
      />
    </Box>
  );
}
