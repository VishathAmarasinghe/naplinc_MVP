'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { POST_TEMPLATE_CONTENT_MAX_WIDTH, POST_TEMPLATE_INPUT_SX } from '../postTemplateFormStyles';
import type { PostTemplateSharedSettings } from '../types';
import type { BookLearningsFormState } from './bookLearningsTypes';
import type { BookLearningsValidation } from './bookLearningsValidation';

const TAKEAWAYS_PROMPT = 'List 2–5 lessons from the book (one per line).';
const TAKEAWAYS_EXAMPLE = `• Small habits compound — 1% better each day adds up
• Focus on identity ("become a reader") not outcomes alone
• Environment design beats relying on willpower`;

function TakeawaysInputSection({
  value,
  onChange,
  error,
  helperText,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: boolean;
  helperText?: string;
}) {
  const theme = useTheme();
  const showHint = !value.trim();

  return (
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
        Key Takeaways
      </Typography>

      <Box
        sx={{
          position: 'relative',
          borderRadius: 1,
          border: `1px solid ${error ? theme.palette.error.main : alpha(theme.palette.primary.main, 0.1)}`,
          background: `linear-gradient(165deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, ${alpha(theme.palette.primary.light, 0.03)} 42%, ${theme.palette.background.paper} 100%)`,
          minHeight: 200,
        }}
      >
        {showHint ? (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              px: 2.25,
              py: 2,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          >
            <Typography
              variant="body1"
              color="text.secondary"
              sx={{ lineHeight: 1.65, fontSize: '0.95rem', textAlign: 'left' }}
            >
              {TAKEAWAYS_PROMPT}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                mt: 2.5,
                lineHeight: 1.65,
                color: alpha(theme.palette.text.secondary, 0.75),
                fontSize: '0.9rem',
                textAlign: 'left',
                whiteSpace: 'pre-line',
              }}
            >
              <Box component="span" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                Example:
              </Box>
              {'\n'}
              {TAKEAWAYS_EXAMPLE}
            </Typography>
          </Box>
        ) : null}

        <Box
          component="textarea"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label="Key takeaways"
          placeholder={showHint ? undefined : TAKEAWAYS_PROMPT}
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'block',
            width: '100%',
            minHeight: 200,
            p: 2.25,
            border: 'none',
            outline: 'none',
            resize: 'vertical',
            bgcolor: 'transparent',
            color: 'text.primary',
            fontFamily: theme.typography.fontFamily,
            fontSize: '0.95rem',
            lineHeight: 1.65,
          }}
        />
      </Box>
      {helperText ? (
        <Typography
          variant="caption"
          color={error ? 'error' : 'text.secondary'}
          sx={{ mt: 1, display: 'block', textAlign: 'left' }}
        >
          {helperText}
        </Typography>
      ) : null}
    </Paper>
  );
}

export type BookLearningsFormProps = {
  form: BookLearningsFormState;
  settings: PostTemplateSharedSettings;
  validation: BookLearningsValidation;
  onFormChange: (next: BookLearningsFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function BookLearningsForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: BookLearningsFormProps) {
  const patch = (partial: Partial<BookLearningsFormState>) => {
    onFormChange({ ...form, ...partial });
  };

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
          Share Your Learnings From A Book
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
          Turn book insights into a structured LinkedIn post — not a summary essay.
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
                Book Details
              </Typography>
              <Stack spacing={2}>
                <Box>
                  <PostTemplateSettingLabel>Book title</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. Atomic Habits"
                    value={form.bookTitle}
                    onChange={(e) => patch({ bookTitle: e.target.value })}
                    error={Boolean(validation.errors.bookTitle)}
                    helperText={validation.errors.bookTitle}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Author</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. James Clear"
                    value={form.author}
                    onChange={(e) => patch({ author: e.target.value })}
                    error={Boolean(validation.errors.author)}
                    helperText={validation.errors.author}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
              </Stack>
            </Paper>

            <TakeawaysInputSection
              value={form.keyTakeaways}
              onChange={(v) => patch({ keyTakeaways: v })}
              error={Boolean(validation.errors.keyTakeaways)}
              helperText={
                validation.errors.keyTakeaways ||
                'Aim for 2–5 takeaways we can shape into a scannable post.'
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
                  <PostTemplateSettingLabel>Who is this for?</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. Product leaders exploring better habits"
                    value={form.whoItsFor}
                    onChange={(e) => patch({ whoItsFor: e.target.value })}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Favorite quote</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="A line worth including in the post"
                    value={form.favoriteQuote}
                    onChange={(e) => patch({ favoriteQuote: e.target.value })}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Your angle</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={5}
                    placeholder="Why you recommend it or how you applied it"
                    value={form.personalAngle}
                    onChange={(e) => patch({ personalAngle: e.target.value })}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Call to action</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. What book changed your thinking?"
                    value={form.cta}
                    onChange={(e) => patch({ cta: e.target.value })}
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
              <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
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
              <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
            </Paper>
            {historyPanel}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
