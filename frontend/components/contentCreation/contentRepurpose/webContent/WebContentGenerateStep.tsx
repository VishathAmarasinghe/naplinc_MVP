'use client';

import * as React from 'react';
import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import type { DocumentGenerateSettings, PostBrief } from './webContentTypes';
import { DocumentsGeneratePanel } from '../documents/DocumentsGeneratePanel';

export type WebContentGenerateStepProps = {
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
};

export function WebContentGenerateStep({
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
}: WebContentGenerateStepProps) {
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
        sx={{ mb: 2, flexShrink: 0 }}
      >
        {fullscreen ? (
          <IconButton size="small" aria-label="Back to web content intelligence" onClick={onBack}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={onBack}
            sx={{ textTransform: 'none' }}
          >
            Back to web content intelligence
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
        Your brief and instruction are on the left. Use Generate there after adjusting settings on the right.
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
