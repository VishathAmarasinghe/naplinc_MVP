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
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { POST_TEMPLATE_CONTENT_MAX_WIDTH, POST_TEMPLATE_INPUT_SX } from '../postTemplateFormStyles';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import type { RecentLearningFormState } from './recentLearningTypes';
import type { RecentLearningValidation } from './recentLearningValidation';

const LEARNED_PROMPT = 'What changed in your thinking? Share the insight in your own words.';
const LEARNED_EXAMPLE = `I used to think more features meant more retention. After talking to 12 churned users, I learned they left because onboarding never showed the core workflow — not because we lacked bells and whistles.`;

export type RecentLearningFormProps = {
  form: RecentLearningFormState;
  settings: PostTemplateSharedSettings;
  validation: RecentLearningValidation;
  onFormChange: (next: RecentLearningFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function RecentLearningForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: RecentLearningFormProps) {
  const patch = (partial: Partial<RecentLearningFormState>) => {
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
          Share Your Recent Learning
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
          Turn something you just learned into a story-driven LinkedIn post.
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
              sectionTitle="What You Learned"
              value={form.whatYouLearned}
              onChange={(v) => patch({ whatYouLearned: v })}
              prompt={LEARNED_PROMPT}
              example={LEARNED_EXAMPLE}
              ariaLabel="What you learned"
              minHeight={220}
              error={Boolean(validation.errors.whatYouLearned)}
              helperText={
                validation.errors.whatYouLearned ||
                'Lead with the insight — we will shape it into a story → lesson post.'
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
                How You Learned It
              </Typography>
              <PostTemplateSettingLabel>Context</PostTemplateSettingLabel>
              <TextField
                fullWidth
                size="small"
                placeholder="e.g. User interviews, a course, a failed launch, a mentor conversation"
                value={form.howYouLearnedIt}
                onChange={(e) => patch({ howYouLearnedIt: e.target.value })}
                error={Boolean(validation.errors.howYouLearnedIt)}
                helperText={validation.errors.howYouLearnedIt}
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
                  <PostTemplateSettingLabel>Why it matters</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={5}
                    placeholder="Why should your audience care?"
                    value={form.whyItMatters}
                    onChange={(e) => patch({ whyItMatters: e.target.value })}
                    error={Boolean(validation.errors.whyItMatters)}
                    helperText={validation.errors.whyItMatters}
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
                    placeholder="One practical takeaway they can apply"
                    value={form.adviceForReader}
                    onChange={(e) => patch({ adviceForReader: e.target.value })}
                    error={Boolean(validation.errors.adviceForReader)}
                    helperText={validation.errors.adviceForReader}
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
