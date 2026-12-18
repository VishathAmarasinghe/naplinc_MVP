'use client';

import * as React from 'react';
import {
  Autocomplete,
  Box,
  Chip,
  FormControl,
  MenuItem,
  Paper,
  Select,
  type SelectChangeEvent,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  AUDIENCE_PRESET_CHIPS,
  LENGTH_OPTIONS,
  TONE_OF_VOICE_OPTIONS,
} from '@/components/contentCreation/textPostConstants';
import { PostTemplateSettingLabel } from '@/components/contentCreation/postTemplates/PostTemplateSettingLabel';
import { POST_TEMPLATE_INPUT_SX } from '@/components/contentCreation/postTemplates/postTemplateFormStyles';
import type { DocumentGenerateSettings } from './documentsTypes';
import { TRANSFORMATION_INTENT_OPTIONS } from './documentsConstants';

const INTENT_LABELS = TRANSFORMATION_INTENT_OPTIONS.map((o) => o.label);

export type DocumentsGenerateSettingsFieldsProps = {
  intent: string;
  settings: DocumentGenerateSettings;
  onIntentChange: (value: string) => void;
  onSettingsChange: (settings: DocumentGenerateSettings) => void;
};

export function DocumentsGenerateSettingsFields({
  intent,
  settings,
  onIntentChange,
  onSettingsChange,
}: DocumentsGenerateSettingsFieldsProps) {
  const [customAudienceInput, setCustomAudienceInput] = React.useState('');

  const patchSettings = (partial: Partial<DocumentGenerateSettings>) => {
    onSettingsChange({ ...settings, ...partial });
  };

  const toggleAudienceTag = (tag: string) => {
    const next = settings.audienceTags.includes(tag)
      ? settings.audienceTags.filter((t) => t !== tag)
      : [...settings.audienceTags, tag];
    patchSettings({ audienceTags: next });
  };

  const addCustomAudience = () => {
    const trimmed = customAudienceInput.trim();
    if (!trimmed) return;
    if (!settings.audienceTags.includes(trimmed)) {
      patchSettings({ audienceTags: [...settings.audienceTags, trimmed] });
    }
    setCustomAudienceInput('');
  };

  const handleAudienceInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomAudience();
    }
  };

  return (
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
        sx={{ mb: 2.5, letterSpacing: '-0.01em', textAlign: 'left' }}
      >
        Generation Settings
      </Typography>

      <Stack spacing={3}>
        <Box>
          <PostTemplateSettingLabel>Transformation intent</PostTemplateSettingLabel>
          <Autocomplete
            freeSolo
            options={INTENT_LABELS}
            value={intent}
            onChange={(_e, value) => onIntentChange(value ?? '')}
            onInputChange={(_e, value, reason) => {
              if (reason === 'input') onIntentChange(value);
            }}
            sx={{ maxWidth: 480 }}
            renderInput={(params) => (
              <TextField
                {...params}
                size="small"
                placeholder="Select a style or type your own"
                sx={POST_TEMPLATE_INPUT_SX}
              />
            )}
          />
        </Box>

        <Box>
          <PostTemplateSettingLabel>Post Length</PostTemplateSettingLabel>
          <ToggleButtonGroup
            exclusive
            value={settings.length}
            size="small"
            onChange={(_e, v: string | null) => {
              if (v) patchSettings({ length: v });
            }}
            sx={{
              alignSelf: 'flex-start',
              '& .MuiToggleButton-root': {
                py: 1,
                px: 2.5,
                textTransform: 'none',
                fontWeight: 500,
              },
            }}
          >
            {LENGTH_OPTIONS.map((opt) => (
              <ToggleButton key={opt.value} value={opt.value}>
                {opt.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>

        <Box>
          <PostTemplateSettingLabel>Tone</PostTemplateSettingLabel>
          <FormControl size="small" sx={{ minWidth: 220, maxWidth: 360 }}>
            <Select
              value={settings.tone}
              onChange={(e: SelectChangeEvent) => patchSettings({ tone: e.target.value })}
              sx={POST_TEMPLATE_INPUT_SX}
            >
              {TONE_OF_VOICE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Box>
          <PostTemplateSettingLabel>Audience</PostTemplateSettingLabel>
          <TextField
            size="small"
            fullWidth
            sx={{ mb: 1.5, ...POST_TEMPLATE_INPUT_SX }}
            placeholder="Type a custom audience and press enter"
            value={customAudienceInput}
            onChange={(e) => setCustomAudienceInput(e.target.value)}
            onKeyDown={handleAudienceInputKeyDown}
            onBlur={addCustomAudience}
          />
          {settings.audienceTags.length > 0 ? (
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mb: 1.5 }}>
              {settings.audienceTags.map((tag) => (
                <Chip
                  key={tag}
                  label={tag}
                  size="small"
                  color="primary"
                  onDelete={() => toggleAudienceTag(tag)}
                />
              ))}
            </Stack>
          ) : null}
          <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
            {AUDIENCE_PRESET_CHIPS.filter((preset) => !settings.audienceTags.includes(preset)).map(
              (preset) => (
                <Chip
                  key={preset}
                  label={preset}
                  size="small"
                  variant="outlined"
                  clickable
                  onClick={() => toggleAudienceTag(preset)}
                  sx={{
                    borderColor: 'divider',
                    '&:hover': { borderColor: 'primary.main' },
                  }}
                />
              )
            )}
          </Stack>
        </Box>
      </Stack>
    </Paper>
  );
}
