'use client';

import * as React from 'react';
import {
  Box,
  Button,
  FormControl,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { POST_TEMPLATE_CONTENT_MAX_WIDTH, POST_TEMPLATE_INPUT_SX } from '../postTemplateFormStyles';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import {
  TIPS_TOPIC_AUDIENCE_LEVELS,
  type TipsTopicFormState,
} from './tipsTopicTypes';
import type { TipsTopicValidation } from './tipsTopicValidation';

const TIPS_PROMPT = 'List your tips — one per line. Numbered lists work best.';
const TIPS_EXAMPLE = `1. Start with the outcome, not the tool — define what "good" looks like before you optimize.
2. Batch similar tasks into one block instead of switching contexts all day.
3. Review your week every Friday: what moved the needle vs. what felt busy?`;

export type TipsTopicFormProps = {
  form: TipsTopicFormState;
  settings: PostTemplateSharedSettings;
  validation: TipsTopicValidation;
  onFormChange: (next: TipsTopicFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function TipsTopicForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: TipsTopicFormProps) {
  const patch = (partial: Partial<TipsTopicFormState>) => {
    onFormChange({ ...form, ...partial });
  };

  const settingsPanel = (
    <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
  );

  return (
    <Box sx={{ boxSizing: 'border-box', width: '100%' }}>
      <Stack
        spacing={1}
        sx={{
          mb: 2.5,
          alignItems: 'flex-start',
          textAlign: 'left',
          width: '100%',
          maxWidth: { xs: '100%', md: POST_TEMPLATE_CONTENT_MAX_WIDTH.md, lg: 'none' },
        }}
      >
        <Typography variant="h5" component="h1" fontWeight={600} sx={{ letterSpacing: '-0.02em' }}>
          Share Tips On A Topic
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
          Turn practical advice into a scannable, value-driven LinkedIn post.
        </Typography>
      </Stack>

      <Box
        sx={{
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: POST_TEMPLATE_CONTENT_MAX_WIDTH,
          mx: { xs: 0, lg: 'auto' },
        }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={{ xs: 3, md: 4 }}
          alignItems={{ md: 'flex-start' }}
          sx={{ width: '100%' }}
        >
          <Stack spacing={3} sx={{ flex: '1 1 0%', minWidth: 0 }}>
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, boxShadow: 'none' }}>
              <Typography
                variant="caption"
                component="p"
                sx={{
                  mb: 1.5,
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  textAlign: 'left',
                }}
              >
                Topic
              </Typography>
              <PostTemplateSettingLabel>What are your tips about?</PostTemplateSettingLabel>
              <TextField
                fullWidth
                size="small"
                placeholder="e.g. Remote team productivity, LinkedIn hooks, onboarding new hires"
                value={form.topic}
                onChange={(e) => patch({ topic: e.target.value })}
                error={Boolean(validation.errors.topic)}
                helperText={validation.errors.topic}
                sx={POST_TEMPLATE_INPUT_SX}
              />
            </Paper>

            <TemplateGradientTextarea
              sectionTitle="Your Tips"
              value={form.tips}
              onChange={(v) => patch({ tips: v })}
              prompt={TIPS_PROMPT}
              example={TIPS_EXAMPLE}
              ariaLabel="Your tips"
              minHeight={240}
              error={Boolean(validation.errors.tips)}
              helperText={
                validation.errors.tips ||
                'At least 3 tips, one per line — numbered or bulleted lists work well.'
              }
            />

            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, boxShadow: 'none' }}>
              <Typography
                variant="subtitle1"
                fontWeight={600}
                sx={{ mb: 2, letterSpacing: '-0.01em', textAlign: 'left' }}
              >
                Optional Details
              </Typography>
              <Stack spacing={2}>
                <Box>
                  <PostTemplateSettingLabel>Audience level</PostTemplateSettingLabel>
                  <FormControl fullWidth size="small" sx={POST_TEMPLATE_INPUT_SX}>
                    <Select
                      displayEmpty
                      value={form.audienceLevel}
                      onChange={(e) =>
                        patch({ audienceLevel: e.target.value as TipsTopicFormState['audienceLevel'] })
                      }
                      renderValue={(selected) => {
                        if (!selected) {
                          return (
                            <Typography component="span" color="text.secondary">
                              Select level (optional)
                            </Typography>
                          );
                        }
                        return TIPS_TOPIC_AUDIENCE_LEVELS.find((l) => l.value === selected)?.label;
                      }}
                    >
                      <MenuItem value="">
                        <em>None</em>
                      </MenuItem>
                      {TIPS_TOPIC_AUDIENCE_LEVELS.map((level) => (
                        <MenuItem key={level.value} value={level.value}>
                          {level.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Common mistake to avoid</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. Optimizing tools before clarifying the workflow"
                    value={form.mistakeToAvoid}
                    onChange={(e) => patch({ mistakeToAvoid: e.target.value })}
                    error={Boolean(validation.errors.mistakeToAvoid)}
                    helperText={validation.errors.mistakeToAvoid}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
              </Stack>
            </Paper>

            <Paper
              variant="outlined"
              sx={{
                p: { xs: 2.5, sm: 3 },
                borderRadius: 1.5,
                bgcolor: 'background.paper',
                display: { xs: 'block', md: 'none' },
              }}
            >
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2.5, textAlign: 'left' }}>
                Generation Settings
              </Typography>
              {settingsPanel}
            </Paper>

            <Box>
              <Button
                variant="contained"
                size="large"
                startIcon={<AutoAwesomeOutlinedIcon />}
                disabled={generateDisabled}
                onClick={onGenerate}
                sx={{ minWidth: 200, mb: 2 }}
              >
                Generate Post
              </Button>
            </Box>

            {historyPanel ? (
              <Box sx={{ display: { xs: 'block', md: 'none' } }}>{historyPanel}</Box>
            ) : null}
          </Stack>

          <Stack
            spacing={3}
            sx={{
              width: { xs: '100%', md: 348, xl: 380 },
              flexShrink: 0,
              display: { xs: 'none', md: 'flex' },
              position: 'sticky',
              top: (t) => t.spacing(2),
              alignSelf: 'flex-start',
              maxHeight: { md: 'calc(100vh - 112px)', xl: 'calc(100vh - 104px)' },
              overflow: 'auto',
            }}
          >
            <Paper
              variant="outlined"
              sx={{
                p: { xs: 2.5, sm: 3 },
                borderRadius: 1.5,
                bgcolor: 'background.paper',
              }}
            >
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2.5, textAlign: 'left' }}>
                Generation Settings
              </Typography>
              {settingsPanel}
            </Paper>
            {historyPanel}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
