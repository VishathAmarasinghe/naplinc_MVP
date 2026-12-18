'use client';

import * as React from 'react';
import { Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { POST_TEMPLATE_CONTENT_MAX_WIDTH, POST_TEMPLATE_INPUT_SX } from '../postTemplateFormStyles';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import type { RecentStruggleFormState } from './recentStruggleTypes';
import type { RecentStruggleValidation } from './recentStruggleValidation';

const STRUGGLE_PROMPT = 'What happened? Be honest — setbacks make the best stories.';
const STRUGGLE_EXAMPLE = `We spent six weeks building a feature nobody asked for.

I was convinced more options would increase activation. Usage flatlined. Support tickets went up. The team was exhausted.

The hard part wasn't the failure — it was admitting I'd optimized for my idea, not customer pain.`;

export type RecentStruggleFormProps = {
  form: RecentStruggleFormState;
  settings: PostTemplateSharedSettings;
  validation: RecentStruggleValidation;
  onFormChange: (next: RecentStruggleFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function RecentStruggleForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: RecentStruggleFormProps) {
  const patch = (partial: Partial<RecentStruggleFormState>) => {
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
          Share A Recent Struggle
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
          Turn a challenge or failure into an honest, story-driven LinkedIn post.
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
            <TemplateGradientTextarea
              sectionTitle="What Went Wrong"
              value={form.struggle}
              onChange={(v) => patch({ struggle: v })}
              prompt={STRUGGLE_PROMPT}
              example={STRUGGLE_EXAMPLE}
              ariaLabel="What went wrong"
              minHeight={220}
              error={Boolean(validation.errors.struggle)}
              helperText={
                validation.errors.struggle ||
                'Set the scene — context, stakes, and what did not go as planned.'
              }
            />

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
                What You Learned
              </Typography>
              <PostTemplateSettingLabel>Lesson or takeaway</PostTemplateSettingLabel>
              <TextField
                fullWidth
                multiline
                minRows={3}
                maxRows={8}
                placeholder="What would you do differently? What insight came from this?"
                value={form.whatYouLearned}
                onChange={(e) => patch({ whatYouLearned: e.target.value })}
                error={Boolean(validation.errors.whatYouLearned)}
                helperText={validation.errors.whatYouLearned}
                sx={POST_TEMPLATE_INPUT_SX}
              />
            </Paper>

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
                  <PostTemplateSettingLabel>Before / after</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={5}
                    placeholder="How things changed once you applied the lesson"
                    value={form.beforeAfter}
                    onChange={(e) => patch({ beforeAfter: e.target.value })}
                    error={Boolean(validation.errors.beforeAfter)}
                    helperText={validation.errors.beforeAfter}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Advice for others</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={5}
                    placeholder="One thing you'd tell someone facing something similar"
                    value={form.advice}
                    onChange={(e) => patch({ advice: e.target.value })}
                    error={Boolean(validation.errors.advice)}
                    helperText={validation.errors.advice}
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
