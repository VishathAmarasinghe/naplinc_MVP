'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { POST_TEMPLATE_INPUT_SX } from '@/components/contentCreation/postTemplates/postTemplateFormStyles';
import type { DocumentGenerateSettings, PostBrief } from './documentsTypes';
import { DocumentsGenerateSettingsFields } from './DocumentsGenerateSettingsFields';
import { RepurposeGenerateBriefSummary } from '../shared/RepurposeGenerateBriefSummary';

export type DocumentsGeneratePanelProps = {
  instruction: string;
  intent: string;
  settings: DocumentGenerateSettings;
  onInstructionChange: (value: string) => void;
  onIntentChange: (value: string) => void;
  onSettingsChange: (settings: DocumentGenerateSettings) => void;
  onGenerate: () => void;
  generateDisabled?: boolean;
  generateLabel?: string;
  brief?: PostBrief;
  /** Left content + right settings on large screens. */
  splitLayout?: boolean;
};

export function DocumentsGeneratePanel({
  instruction,
  intent,
  settings,
  onInstructionChange,
  onIntentChange,
  onSettingsChange,
  onGenerate,
  generateDisabled = false,
  generateLabel = 'Generate Post',
  brief,
  splitLayout = false,
}: DocumentsGeneratePanelProps) {
  const generateButton = (
    <Box sx={{ flexShrink: 0 }}>
      <Button
        variant="contained"
        size="large"
        startIcon={<AutoAwesomeOutlinedIcon />}
        disabled={generateDisabled || !instruction.trim()}
        onClick={onGenerate}
        sx={{ minWidth: 200 }}
      >
        {generateLabel}
      </Button>
    </Box>
  );

  const instructionBlock = (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2.5, sm: 3 },
        borderRadius: 1.5,
        bgcolor: 'background.paper',
      }}
    >
      <Typography
        variant="subtitle1"
        fontWeight={600}
        sx={{ mb: 2, letterSpacing: '-0.01em', textAlign: 'left' }}
      >
        Your instruction
      </Typography>
      <TextField
        fullWidth
        multiline
        minRows={splitLayout ? 8 : 4}
        maxRows={splitLayout ? 16 : 10}
        placeholder="e.g. Write a LinkedIn post about key insights for founders"
        value={instruction}
        onChange={(e) => onInstructionChange(e.target.value)}
        sx={POST_TEMPLATE_INPUT_SX}
      />
    </Paper>
  );

  const settingsBlock = (
    <DocumentsGenerateSettingsFields
      intent={intent}
      settings={settings}
      onIntentChange={onIntentChange}
      onSettingsChange={onSettingsChange}
    />
  );

  if (!splitLayout) {
    return (
      <Stack spacing={3}>
        {brief ? <RepurposeGenerateBriefSummary brief={brief} /> : null}
        {instructionBlock}
        {generateButton}
        {settingsBlock}
      </Stack>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        gap: 3,
        alignItems: { lg: 'flex-start' },
        width: '100%',
      }}
    >
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
      >
        {brief ? <RepurposeGenerateBriefSummary brief={brief} /> : null}
        {instructionBlock}
        {generateButton}
      </Box>

      <Box
        sx={{
          width: { xs: '100%', lg: 360, xl: 400 },
          flexShrink: 0,
          position: { lg: 'sticky' },
          top: { lg: 24 },
          alignSelf: { lg: 'flex-start' },
        }}
      >
        {settingsBlock}
      </Box>
    </Box>
  );
}
