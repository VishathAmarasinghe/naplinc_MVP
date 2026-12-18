'use client';

import * as React from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import { Loader, Shimmer } from '@/components/ai';
import { markdownEmphasisToLinkedInUnicode } from '@/lib/markdownLinkedInNormalize';
import { TextPostEditorPreviewView } from './TextPostEditorPreviewView';
import {
  consumePostGenerationStream,
  type PostGenerationStreamEvent,
  type StreamStepId,
} from '@/services/postGenerationStream';
import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';

type StepUi = {
  id: StreamStepId;
  title: string;
  subtitle: string;
};

const STEPS: StepUi[] = [
  {
    id: 'normalize',
    title: 'Intake Specialist',
    subtitle: 'Normalizes Your Brief, Policies, And Locale So Every Agent Works From One Truth.',
  },
  {
    id: 'brief',
    title: 'Editorial Strategist',
    subtitle: 'Builds A Structured Creative Brief: Angle, Key Points, Structure, And Voice Guardrails.',
  },
  {
    id: 'writer',
    title: 'LinkedIn Writer',
    subtitle: 'Drafts Feed-Ready Copy: Hook, Scannable Paragraphs, And A Clear Close.',
  },
  {
    id: 'validate',
    title: 'Quality Review',
    subtitle: 'Checks Length, Hashtags, Emojis, Must-Include, And Must-Avoid Rules.',
  },
];

type StepState = 'pending' | 'active' | 'complete' | 'error';

function initialStepMap(): Record<StreamStepId, { status: StepState; detail?: Record<string, unknown> }> {
  return {
    normalize: { status: 'pending' },
    brief: { status: 'pending' },
    writer: { status: 'pending' },
    validate: { status: 'pending' },
  };
}

type FeedBlock = {
  id: string;
  title: string;
  content: React.ReactNode;
};

function formatStepOutput(id: StreamStepId, d: Record<string, unknown>): React.ReactNode {
  if (id === 'normalize') {
    const audienceTags = Array.isArray(d.audienceTags)
      ? (d.audienceTags as string[])
      : [];
    return (
      <Stack spacing={0.75}>
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.06 }}>
          Idea Preview
        </Typography>
        <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
          {String(d.ideaPreview ?? d.topicPreview ?? '')}
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Chip size="small" label={`Tone: ${String(d.tone ?? '')}`} variant="outlined" />
          <Chip size="small" label={`Length: ${String(d.length ?? '')}`} variant="outlined" />
          {audienceTags.map((tag) => (
            <Chip key={tag} size="small" label={tag} variant="outlined" color="primary" />
          ))}
        </Stack>
      </Stack>
    );
  }
  if (id === 'brief') {
    return (
      <Stack spacing={0.75}>
        <Typography variant="body2" fontWeight={600}>
          {String(d.workingTitle ?? '')}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {String(d.oneLine ?? '')}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {Number(d.keyPointsCount ?? 0)} Key Points Planned
        </Typography>
      </Stack>
    );
  }
  if (id === 'writer') {
    return (
      <Stack spacing={0.75}>
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.06 }}>
          Opening Line
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {String(d.hookPreview ?? '')}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Draft Length: {Number(d.charCount ?? 0)} Characters
        </Typography>
      </Stack>
    );
  }
  if (id === 'validate') {
    const ok = Boolean(d.ok);
    const issues = Array.isArray(d.issues) ? (d.issues as string[]) : [];
    return (
      <Stack spacing={0.5}>
        <Typography variant="body2" color={ok ? 'success.main' : 'warning.main'} fontWeight={600}>
          {ok ? 'Checks Passed.' : 'Review Notes'}
        </Typography>
        {!ok && issues.length > 0 ? (
          <Stack spacing={0.25}>
            {issues.map((iss) => (
              <Typography key={iss} variant="caption" color="text.secondary">
                {iss}
              </Typography>
            ))}
          </Stack>
        ) : null}
      </Stack>
    );
  }
  return null;
}

export type TextPostAgentPipelineViewProps = {
  workspaceId: string;
  payload: TextPostGenerationPayload;
  onBack: () => void;
  /** Hides app chrome via parent; uses full viewport height for panels. */
  fullscreen?: boolean;
  /** Fires when streaming finishes successfully — for refreshing persisted history lists. */
  onPipelineComplete?: (info: {
    runId: string;
    final: Extract<PostGenerationStreamEvent, { type: 'done' }>['final'];
    validation: Extract<PostGenerationStreamEvent, { type: 'done' }>['validation'];
  }) => void;
};

export function TextPostAgentPipelineView({
  workspaceId,
  payload,
  onBack,
  fullscreen = false,
  onPipelineComplete,
}: TextPostAgentPipelineViewProps) {
  const theme = useTheme();
  const onPipelineCompleteRef = React.useRef(onPipelineComplete);
  React.useEffect(() => {
    onPipelineCompleteRef.current = onPipelineComplete;
  }, [onPipelineComplete]);
  const abortRef = React.useRef<AbortController | null>(null);
  const activityScrollRef = React.useRef<HTMLDivElement | null>(null);
  const postTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [runId, setRunId] = React.useState<string | null>(null);
  const [steps, setSteps] = React.useState(initialStepMap);
  const [streamError, setStreamError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<PostGenerationStreamEvent & { type: 'done' } | null>(null);
  const [feed, setFeed] = React.useState<FeedBlock[]>([]);
  const [livePostText, setLivePostText] = React.useState('');

  React.useEffect(() => {
    abortRef.current = new AbortController();
    const ac = abortRef.current;
    setSteps(initialStepMap());
    setStreamError(null);
    setDone(null);
    setRunId(null);
    setFeed([]);
    setLivePostText('');

    const mark = (id: StreamStepId, status: StepState, detail?: Record<string, unknown>) => {
      setSteps((prev) => ({
        ...prev,
        [id]: { status, detail: detail ?? prev[id]?.detail },
      }));
    };

    const startStream = async () => {
      try {
        await consumePostGenerationStream(
          workspaceId,
          payload,
          (evt: PostGenerationStreamEvent) => {
            if (evt.type === 'run') {
              setRunId(evt.runId);
              setFeed((prev) => [
                ...prev,
                {
                  id: `run-${evt.runId}`,
                  title: 'Session Started',
                  content: (
                    <Typography variant="body2" color="text.secondary">
                      Run {evt.runId.slice(0, 8)}… Active. Agent Steps And Notes Appear Here.
                    </Typography>
                  ),
                },
              ]);
              return;
            }
            if (evt.type === 'post_text_preview') {
              setLivePostText(markdownEmphasisToLinkedInUnicode(evt.text));
              return;
            }
            if (evt.type === 'step') {
              if (evt.status === 'started') {
                mark(evt.step, 'active', evt.detail);
              }
              if (evt.status === 'completed') {
                mark(evt.step, 'complete', evt.detail);
                const detail = evt.detail ?? {};
                setFeed((prev) => [
                  ...prev,
                  {
                    id: `${evt.step}-${Date.now()}`,
                    title: `${STEPS.find((s) => s.id === evt.step)?.title ?? evt.step} — Complete`,
                    content: formatStepOutput(evt.step, detail),
                  },
                ]);
              }
              if (evt.status === 'failed') {
                mark(evt.step, 'error', evt.detail);
              }
              return;
            }
            if (evt.type === 'done') {
              setDone(evt);
              setLivePostText(markdownEmphasisToLinkedInUnicode(evt.final.postText));
              STEPS.forEach((s) => mark(s.id, 'complete'));
              emitToast('Your Post Is Ready.', 'success');
              onPipelineCompleteRef.current?.({
                runId: evt.runId,
                final: evt.final,
                validation: evt.validation,
              });
              return;
            }
            if (evt.type === 'error') {
              setStreamError(evt.message);
              emitToast(evt.message, 'error');
            }
          },
          { signal: ac.signal }
        );
      } catch (e: unknown) {
        if ((e as Error).name === 'AbortError') return;
        const msg = APIService.getErrorMessage(e);
        setStreamError(msg);
        emitToast(msg, 'error');
      }
    };

    void startStream();
    return () => {
      ac.abort();
    };
  }, [workspaceId, payload]);

  const activeStepId = (Object.keys(steps) as StreamStepId[]).find((id) => steps[id]?.status === 'active');
  const activeStepTitle = activeStepId ? STEPS.find((s) => s.id === activeStepId)?.title : null;
  const pipelineRunning = Boolean(runId) && !done;
  const waitingForFirstStep =
    pipelineRunning &&
    !activeStepId &&
    STEPS.every((s) => steps[s.id]?.status === 'pending');

  const shimmerLabel =
    pipelineRunning && activeStepTitle
      ? `${activeStepTitle} Is Working…`
      : pipelineRunning && waitingForFirstStep
        ? 'Connecting To Agents…'
        : null;

  const postBody = done?.final?.postText ?? livePostText ?? '';
  const showPostShimmer = pipelineRunning && !postBody.trim();

  React.useLayoutEffect(() => {
    const el = activityScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [feed, shimmerLabel]);

  React.useLayoutEffect(() => {
    const el = postTextareaRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [postBody]);

  const rootSx = fullscreen
    ? {
        flex: 1,
        minHeight: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column' as const,
        overflow: 'hidden',
        /** Editor preview is edge-to-edge; pipeline run keeps padding */
        p: done ? 0 : { xs: 2, sm: 3 },
      }
    : undefined;

  const panelMaxHeight = fullscreen ? '100%' : { md: 'min(70vh, 720px)' };

  if (done) {
    return (
      <Box sx={rootSx}>
        {streamError ? (
          <Alert severity="error" sx={{ m: 2, flexShrink: 0 }} onClose={() => setStreamError(null)}>
            {streamError}
          </Alert>
        ) : null}
        <Box sx={{ flex: 1,
          // border:"2px solid green",
          minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <TextPostEditorPreviewView
            workspaceId={workspaceId}
            runId={done.runId}
            initialQualityReview={null}
            initialPostText={done.final.postText}
            validation={done.validation}
            onBackToInputs={onBack}
          />
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={rootSx}>
      <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2, flexShrink: 0 }}>
        <IconButton onClick={onBack} aria-label="Back To Form" edge="start" size="small">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="subtitle1" fontWeight={700} sx={{ flex: 1, minWidth: 160 }}>
          LinkedIn Post Generation
        </Typography>
        {runId ? <Chip size="small" label={`Run ${runId.slice(0, 8)}…`} variant="outlined" color="primary" /> : null}
        <Button variant="outlined" size="small" onClick={onBack}>
          Back To Edit
        </Button>
      </Stack>

      {streamError ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setStreamError(null)}>
          {streamError}
        </Alert>
      ) : null}

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={3}
        alignItems="stretch"
        sx={{
          flex: fullscreen ? 1 : undefined,
          minHeight: fullscreen ? 0 : 360,
          overflow: fullscreen ? 'hidden' : undefined,
        }}
      >
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            borderRadius: 2,
            border: 1,
            borderColor: 'divider',
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            maxHeight: panelMaxHeight,
          }}
        >
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.08, mb: 1.5 }}>
            Generated Post
          </Typography>
          {showPostShimmer ? (
            <Box sx={{ mb: 1 }}>
              <Shimmer as="span" className="text-[0.875rem] leading-relaxed font-[inherit]" duration={2.2}>
                Your Post Will Appear Here As The Writer Streams It…
              </Shimmer>
            </Box>
          ) : null}
          <TextField
            multiline
            minRows={14}
            fullWidth
            value={postBody}
            inputRef={postTextareaRef}
            InputProps={{ readOnly: true }}
            placeholder="Waiting For The LinkedIn Writer…"
            sx={{ flex: 1, '& textarea': { fontFamily: 'inherit', lineHeight: 1.55 } }}
          />
          <Stack direction="row" spacing={2} justifyContent="flex-end" flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
            <Button
              startIcon={<ContentCopyIcon />}
              variant="contained"
              size="small"
              onClick={async () => {
                const text = livePostText || postBody;
                if (!text?.trim() || typeof navigator === 'undefined' || !navigator.clipboard) return;
                try {
                  await navigator.clipboard.writeText(text);
                  emitToast('Copied To Clipboard.', 'success');
                } catch {
                  emitToast('Copy Failed. Select The Text Manually.', 'error');
                }
              }}
              disabled={!postBody.trim()}
            >
              Copy Text
            </Button>
          </Stack>
        </Box>

        <Box
            sx={(theme) => ({
              width: { xs: '100%', md: 320 },
              flexShrink: 0,
              borderRadius: 2,
              p: 2,
              border: `1px solid ${alpha(theme.palette.primary.main, 0.45)}`,
              background:
                theme.palette.mode === 'dark'
                  ? alpha(theme.palette.primary.main, 0.1)
                  : alpha(theme.palette.primary.main, 0.06),
              maxHeight: panelMaxHeight,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            })}
          >
            <Typography variant="overline" sx={{ color: 'primary.main', letterSpacing: 0.08, fontWeight: 700 }}>
              Agent Process
            </Typography>
            <Stack spacing={0} sx={{ mt: 1.5, flexShrink: 0 }}>
              {STEPS.map((def, index) => {
                const st = steps[def.id]?.status;
                const isActive = st === 'active';
                const complete = st === 'complete';
                const errored = st === 'error';
                const statusLine = complete
                  ? 'Complete'
                  : isActive
                    ? 'Running'
                    : errored
                      ? 'Issue'
                      : 'Waiting';
                return (
                  <Stack
                    key={def.id}
                    direction="row"
                    spacing={1.5}
                    alignItems="center"
                    sx={{
                      py: 1.5,
                      borderBottom: index < STEPS.length - 1 ? 1 : 0,
                      borderColor: (t) => alpha(t.palette.primary.main, 0.2),
                    }}
                  >
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isActive ? (
                        <Loader
                          size={28}
                          style={{ color: theme.palette.primary.main }}
                          aria-label={`${def.title} is working`}
                        />
                      ) : complete ? (
                        <CheckCircleIcon sx={{ fontSize: 32, color: 'primary.main' }} />
                      ) : errored ? (
                        <ErrorOutlineIcon sx={{ fontSize: 32, color: 'error.main' }} />
                      ) : (
                        <Box
                          sx={(t) => ({
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            border: `2px solid ${alpha(t.palette.primary.main, 0.35)}`,
                          })}
                        />
                      )}
                    </Box>
                    <Stack spacing={0.25} minWidth={0} flex={1}>
                      <Typography fontWeight={700} sx={{ color: 'primary.main' }}>
                        {def.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {def.subtitle}
                      </Typography>
                      <Typography
                        variant="caption"
                        component="div"
                        sx={{ color: 'primary.light', fontWeight: 600, lineHeight: 1.35 }}
                      >
                        {isActive ? (
                          <Shimmer as="span" className="text-[0.75rem] font-[inherit]" duration={2}>
                            {statusLine}
                          </Shimmer>
                        ) : (
                          statusLine
                        )}
                      </Typography>
                    </Stack>
                  </Stack>
                );
              })}
            </Stack>

            <Typography
              variant="overline"
              sx={{ color: 'primary.main', letterSpacing: 0.08, fontWeight: 700, mt: 2, display: 'block' }}
            >
              Pipeline Activity
            </Typography>
            <Box ref={activityScrollRef} sx={{ flex: 1, overflow: 'auto', pr: 0.5, minHeight: 0, mt: 1 }}>
              <Stack spacing={2}>
                {feed.map((block) => (
                  <Box key={block.id}>
                    <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
                      {block.title}
                    </Typography>
                    {block.content}
                  </Box>
                ))}
                {shimmerLabel ? (
                  <Box sx={{ pt: 0.5 }}>
                    <Shimmer as="span" className="text-[0.875rem] font-[inherit]" duration={2.2}>
                      {shimmerLabel}
                    </Shimmer>
                  </Box>
                ) : null}
              </Stack>
            </Box>
          </Box>
      </Stack>
    </Box>
  );
}
