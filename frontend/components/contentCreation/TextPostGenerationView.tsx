'use client';

import * as React from 'react';
import {
  Box,
  Button,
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
  alpha,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { buildFromScratchPostPayload } from '@/services/postGenerationFromScratch';
import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import { emitToast } from '@/utils/toastEvents';
import { APIService } from '@/services/api';
import {
  AUDIENCE_PRESET_CHIPS,
  IDEA_INPUT_EXAMPLE,
  IDEA_INPUT_PROMPT,
  LENGTH_OPTIONS,
  TONE_OF_VOICE_OPTIONS,
} from './textPostConstants';
import { TextPostAgentPipelineView } from './TextPostAgentPipelineView';
import { TextPostEditorPreviewView } from './TextPostEditorPreviewView';
import { PostGenerationHistoryPanel } from './PostGenerationHistoryPanel';
import { postGenerationService } from '@/services/postGenerationService';
import type { SavedRunPreviewState } from './postGenerationHistoryUtils';
import {
  deriveFormDefaultsFromSavedRun,
  previewFromSavedRun,
} from './postGenerationHistoryUtils';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from './postGenerationRoutes';

type UiPhase = 'form' | 'agents' | 'preview';

function SettingLabel({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="subtitle2" sx={{ fontWeight: 500, color: 'text.secondary', mb: 1.25, textAlign: 'left' }}>
      {children}
    </Typography>
  );
}

function IdeaInputSection({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();
  const showHint = !value.trim();

  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.5 },
        boxShadow: 'none',
      }}
    >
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
        Your Idea
      </Typography>

      <Box
        sx={{
          position: 'relative',
          borderRadius: 1,
          border: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
          background: `linear-gradient(165deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, ${alpha(theme.palette.primary.light, 0.03)} 42%, ${theme.palette.background.paper} 100%)`,
          minHeight: 220,
          transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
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
              {IDEA_INPUT_PROMPT}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                mt: 2.5,
                lineHeight: 1.65,
                color: alpha(theme.palette.text.secondary, 0.75),
                fontSize: '0.9rem',
                textAlign: 'left',
              }}
            >
              <Box component="span" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                Example:
              </Box>{' '}
              {IDEA_INPUT_EXAMPLE}
            </Typography>
          </Box>
        ) : null}

        <Box
          component="textarea"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label="Your idea"
          placeholder={showHint ? undefined : IDEA_INPUT_PROMPT}
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'block',
            width: '100%',
            minHeight: 220,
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
    </Paper>
  );
}

export function TextPostGenerationView() {
  const theme = useTheme();
  const { setHideChrome } = useLayoutChrome();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;

  const [phase, setPhase] = React.useState<UiPhase>('form');
  const [streamKey, setStreamKey] = React.useState(0);
  const [agentPayload, setAgentPayload] = React.useState<TextPostGenerationPayload | null>(null);
  const [previewState, setPreviewState] = React.useState<SavedRunPreviewState | null>(null);
  const [historyRefreshToken, setHistoryRefreshToken] = React.useState(0);

  const [idea, setIdea] = React.useState('');
  const [tone, setTone] = React.useState('professional');
  const [length, setLength] = React.useState('medium');
  const [audienceTags, setAudienceTags] = React.useState<string[]>([]);
  const [customAudienceInput, setCustomAudienceInput] = React.useState('');

  /** Fullscreen chrome (no sidebar / top bar / breadcrumbs) when generating or editing the post. */
  React.useLayoutEffect(() => {
    setHideChrome(phase !== 'form');
  }, [phase, setHideChrome]);

  React.useLayoutEffect(() => {
    const needsImmersiveUrl = phase !== 'form';
    const urlSaysImmersive = isFromScratchImmersiveSearchParams(searchParams);
    if (needsImmersiveUrl === urlSaysImmersive) return;

    const next = new URLSearchParams(searchParams.toString());
    if (needsImmersiveUrl) {
      next.set(FROM_SCRATCH_IMMERSIVE_PARAM, FROM_SCRATCH_IMMERSIVE_VALUE);
      next.delete('view');
    } else {
      next.delete(FROM_SCRATCH_IMMERSIVE_PARAM);
      next.delete('view');
    }
    const q = next.toString();
    const href = q ? `${pathname}?${q}` : pathname;
    router.replace(href, { scroll: false });
  }, [phase, pathname, router, searchParams]);

  React.useEffect(() => {
    return () => setHideChrome(false);
  }, [setHideChrome]);

  const bumpHistoryRefresh = React.useCallback(() => {
    setHistoryRefreshToken((t) => t + 1);
  }, []);

  const toggleAudienceTag = (tag: string) => {
    setAudienceTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const addCustomAudience = () => {
    const trimmed = customAudienceInput.trim();
    if (!trimmed) return;
    setAudienceTags((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setCustomAudienceInput('');
  };

  const handleAudienceInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomAudience();
    }
  };

  const handleStartAgents = () => {
    if (!workspaceId) {
      emitToast('Select A Workspace Before Generating A Post.', 'warning');
      return;
    }
    if (!idea.trim()) return;

    const payload: TextPostGenerationPayload = buildFromScratchPostPayload({
      idea,
      tone,
      length,
      audienceTags,
    });
    setPreviewState(null);
    setAgentPayload(payload);
    setStreamKey((k) => k + 1);
    setPhase('agents');
  };

  const handleBackFromAgents = () => {
    setPhase('form');
    bumpHistoryRefresh();
  };

  const handleBackFromSavedPreview = () => {
    setPhase('form');
    setPreviewState(null);
    bumpHistoryRefresh();
  };

  const handlePipelineComplete = React.useCallback(() => {
    bumpHistoryRefresh();
  }, [bumpHistoryRefresh]);

  const handleOpenHistoryRun = React.useCallback(
    async (runId: string) => {
      if (!workspaceId) return;
      try {
        const run = await postGenerationService.getRun(workspaceId, runId);
        const preview = previewFromSavedRun(run);
        if (!preview) {
          emitToast('This run cannot be opened — it may still be generating or ended without output.', 'info');
          return;
        }
        const defaults = deriveFormDefaultsFromSavedRun(run);
        setIdea(defaults.idea);
        setTone(defaults.tone);
        setLength(defaults.length);
        setAudienceTags(defaults.audienceTags);
        setPreviewState(preview);
        setPhase('preview');
      } catch (e: unknown) {
        emitToast(APIService.getErrorMessage(e), 'error');
      }
    },
    [workspaceId]
  );

  if (phase === 'preview' && workspaceId && previewState) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          height: '100%',
          width: '100%',
          maxWidth: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <TextPostEditorPreviewView
          key={previewState.runId}
          workspaceId={workspaceId}
          runId={previewState.runId}
          initialQualityReview={previewState.initialQualityReview ?? null}
          initialPostText={previewState.initialPostText}
          validation={previewState.validation}
          onBackToInputs={handleBackFromSavedPreview}
        />
      </Box>
    );
  }

  if (phase === 'agents' && agentPayload && workspaceId) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          height: '100%',
          width: '100%',
          maxWidth: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <TextPostAgentPipelineView
          key={streamKey}
          workspaceId={workspaceId}
          payload={agentPayload}
          onBack={handleBackFromAgents}
          fullscreen
          onPipelineComplete={handlePipelineComplete}
        />
      </Box>
    );
  }

  const historySection = workspaceId ? (
    <PostGenerationHistoryPanel
      workspaceId={workspaceId}
      refreshToken={historyRefreshToken}
      onReadyOpenPreview={handleOpenHistoryRun}
    />
  ) : (
    <Paper elevation={0} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65, textAlign: 'left' }}>
        Select a workspace to see generation history.
      </Typography>
    </Paper>
  );

  return (
    <Box
      sx={{
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      {/*
        lg+: hero title/subtitle flush left across the content pane; form + history centered as one band below.
        md and down: hero + columns share one left-aligned capped width so edges line up.
      */}
      <Stack
        spacing={1}
        sx={{
          mb: 2.5,
          alignItems: 'flex-start',
          textAlign: 'left',
          width: '100%',
          maxWidth: {
            xs: '100%',
            md: 'min(1180px, calc(100vw - 160px))',
            lg: 'none',
          },
          mx: { xs: 0, md: 0, lg: 0 },
        }}
      >
        <Typography variant="h5" component="h1" fontWeight={600} sx={{ letterSpacing: '-0.02em', textAlign: 'left' }}>
          Generate Post From Scratch
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6, textAlign: 'left' }}>
          Describe your idea and fine-tune how the post should read.
        </Typography>
      </Stack>

      <Box
        sx={{
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: {
            xs: '100%',
            md: 'min(1180px, calc(100vw - 160px))',
            lg: 'min(1240px, calc(100vw - 168px))',
            xl: 'min(1380px, calc(100vw - 176px))',
          },
          mx: { xs: 0, md: 0, lg: 'auto' },
        }}
      >
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={{ xs: 3, md: 4 }}
        alignItems={{ md: 'flex-start' }}
        sx={{ width: '100%' }}
      >
        <Stack spacing={3} sx={{ flex: '1 1 0%', minWidth: 0 }}>
          <IdeaInputSection value={idea} onChange={setIdea} />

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
                  <SettingLabel>Post Length</SettingLabel>
                  <ToggleButtonGroup
                    exclusive
                    value={length}
                    size="small"
                    onChange={(_e, value: string | null) => {
                      if (value) setLength(value);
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
                  <SettingLabel>Tone</SettingLabel>
                  <FormControl size="small" sx={{ minWidth: 220, maxWidth: 360 }}>
                    <Select
                      value={tone}
                      displayEmpty
                      onChange={(e: SelectChangeEvent) => setTone(e.target.value)}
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
                  <SettingLabel>Audience</SettingLabel>
                  <TextField
                    size="small"
                    fullWidth
                    sx={{
                      mb: 1.5,
                    }}
                    placeholder="Type a custom audience and press enter"
                    value={customAudienceInput}
                    onChange={(e) => setCustomAudienceInput(e.target.value)}
                    onKeyDown={handleAudienceInputKeyDown}
                    onBlur={addCustomAudience}
                  />
                  {audienceTags.length > 0 ? (
                    <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mb: 1.5 }}>
                      {audienceTags.map((tag) => (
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

                  <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mb: 1.5 }}>
                    {AUDIENCE_PRESET_CHIPS.filter((preset) => !audienceTags.includes(preset)).map(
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

            <Box>
              <Button
                variant="contained"
                size="large"
                startIcon={<AutoAwesomeOutlinedIcon />}
                onClick={handleStartAgents}
                disabled={!idea.trim()}
                sx={{ minWidth: 200 }}
              >
                Generate Post
              </Button>
            </Box>

          {/* History below form on small screens */}
          <Box
            sx={{
              display: { xs: 'block', md: 'none' },
              mt: 1,
            }}
          >
            {historySection}
          </Box>
        </Stack>

        <Box
          sx={{
            width: { xs: '100%', md: 348, xl: 380 },
            flexShrink: 0,
            display: { xs: 'none', md: 'block' },
            position: 'sticky',
            top: theme.spacing(2),
            alignSelf: 'flex-start',
            maxHeight: { md: 'calc(100vh - 112px)', xl: 'calc(100vh - 104px)' },
          }}
        >
          {historySection}
        </Box>
      </Stack>
      </Box>
    </Box>
  );
}
