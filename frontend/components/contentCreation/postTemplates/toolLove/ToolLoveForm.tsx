'use client';

import * as React from 'react';
import { Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { POST_TEMPLATE_CONTENT_MAX_WIDTH, POST_TEMPLATE_INPUT_SX } from '../postTemplateFormStyles';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import type { ToolLoveFormState } from './toolLoveTypes';
import type { ToolLoveValidation } from './toolLoveValidation';

const HOW_USE_PROMPT = 'Walk through how you use this tool in your workflow.';
const HOW_USE_EXAMPLE = `I use Notion AI inside our weekly planning doc:
• Summarize customer interview notes into themes
• Turn themes into experiment ideas
• Draft LinkedIn hooks from winning experiments

It saves me ~2 hours every Monday.`;

export type ToolLoveFormProps = {
  form: ToolLoveFormState;
  settings: PostTemplateSharedSettings;
  validation: ToolLoveValidation;
  onFormChange: (next: ToolLoveFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function ToolLoveForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: ToolLoveFormProps) {
  const patch = (partial: Partial<ToolLoveFormState>) => {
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
          Share A Tool You Love
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
          Explain why a tool is useful and how you use it in a practical LinkedIn post.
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
                Tool Details
              </Typography>
              <Stack spacing={2}>
                <Box>
                  <PostTemplateSettingLabel>Tool name</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. Notion, Figma, Cursor"
                    value={form.toolName}
                    onChange={(e) => patch({ toolName: e.target.value })}
                    error={Boolean(validation.errors.toolName)}
                    helperText={validation.errors.toolName}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>What it does</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={4}
                    placeholder="One or two sentences on the core value"
                    value={form.whatItDoes}
                    onChange={(e) => patch({ whatItDoes: e.target.value })}
                    error={Boolean(validation.errors.whatItDoes)}
                    helperText={validation.errors.whatItDoes}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
              </Stack>
            </Paper>

            <TemplateGradientTextarea
              sectionTitle="How You Use It"
              value={form.howYouUseIt}
              onChange={(v) => patch({ howYouUseIt: v })}
              prompt={HOW_USE_PROMPT}
              example={HOW_USE_EXAMPLE}
              ariaLabel="How you use it"
              minHeight={220}
              error={Boolean(validation.errors.howYouUseIt)}
              helperText={
                validation.errors.howYouUseIt ||
                'Be specific — workflows, use cases, or bullet points work well.'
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
                  <PostTemplateSettingLabel>Who should try it</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. Solo founders juggling content and product"
                    value={form.whoShouldTryIt}
                    onChange={(e) => patch({ whoShouldTryIt: e.target.value })}
                    error={Boolean(validation.errors.whoShouldTryIt)}
                    helperText={validation.errors.whoShouldTryIt}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Honest limitation</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. Steeper learning curve for non-technical teams"
                    value={form.limitation}
                    onChange={(e) => patch({ limitation: e.target.value })}
                    error={Boolean(validation.errors.limitation)}
                    helperText={validation.errors.limitation}
                    sx={POST_TEMPLATE_INPUT_SX}
                  />
                </Box>
                <Box>
                  <PostTemplateSettingLabel>Call to action</PostTemplateSettingLabel>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="e.g. What tool could you not live without?"
                    value={form.cta}
                    onChange={(e) => patch({ cta: e.target.value })}
                    error={Boolean(validation.errors.cta)}
                    helperText={validation.errors.cta}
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
