'use client';

import * as React from 'react';
import {
  Box,
  Chip,
  FormControl,
  MenuItem,
  Select,
  type SelectChangeEvent,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import {
  LENGTH_OPTIONS,
  TONE_OF_VOICE_OPTIONS,
  AUDIENCE_PRESET_CHIPS,
} from '../textPostConstants';
import { PostTemplateSettingLabel } from './PostTemplateSettingLabel';
import { POST_TEMPLATE_INPUT_SX } from './postTemplateFormStyles';
import type { PostTemplateSharedSettings as Settings } from './types';

export type PostTemplateSharedSettingsProps = {
  value: Settings;
  onChange: (next: Settings) => void;
};

export function PostTemplateSharedSettingsPanel({ value, onChange }: PostTemplateSharedSettingsProps) {
  const [customAudienceInput, setCustomAudienceInput] = React.useState('');

  const toggleAudienceTag = (tag: string) => {
    const next = value.audienceTags.includes(tag)
      ? value.audienceTags.filter((t) => t !== tag)
      : [...value.audienceTags, tag];
    onChange({ ...value, audienceTags: next });
  };

  const addCustomAudience = () => {
    const trimmed = customAudienceInput.trim();
    if (!trimmed) return;
    if (!value.audienceTags.includes(trimmed)) {
      onChange({ ...value, audienceTags: [...value.audienceTags, trimmed] });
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
    <Stack spacing={3}>
      <Box>
        <PostTemplateSettingLabel>Post Length</PostTemplateSettingLabel>
        <ToggleButtonGroup
          exclusive
          value={value.length}
          size="small"
          onChange={(_e, v: string | null) => {
            if (v) onChange({ ...value, length: v });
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
            value={value.tone}
            onChange={(e: SelectChangeEvent) => onChange({ ...value, tone: e.target.value })}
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
        {value.audienceTags.length > 0 ? (
          <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mb: 1.5 }}>
            {value.audienceTags.map((tag) => (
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
          {AUDIENCE_PRESET_CHIPS.filter((preset) => !value.audienceTags.includes(preset)).map(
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
  );
}
