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
import { TextPostEditorPreviewView } from '@/components/contentCreation/TextPostEditorPreviewView';
import { emitToast } from '@/utils/toastEvents';
import { consumeContentRepurposeGenerateStream } from '@/services/contentRepurposeStream';
import type { StreamStepId, PostGenerationStreamEvent } from '@/services/postGenerationStream';
import type { DocumentGenerateSettings, PostBrief } from './documentsTypes';
import { DOCUMENTS_PIPELINE_STEPS, type DocumentsPipelineStepId } from './documentsGeneratePipeline';

const STREAM_TO_DOC_STEP: Record<StreamStepId, DocumentsPipelineStepId> = {
  normalize: 'intake',
  brief: 'strategy',
  writer: 'writer',
  validate: 'validate',
};

type StepState = 'pending' | 'active' | 'complete' | 'error';

function initialStepMap(): Record<DocumentsPipelineStepId, { status: StepState; detail?: Record<string, unknown> }> {
  return {
    intake: { status: 'pending' },
    strategy: { status: 'pending' },
    writer: { status: 'pending' },
    validate: { status: 'pending' },
  };
}

type FeedBlock = {
  id: string;
  title: string;
  content: React.ReactNode;
};

function formatStreamStepOutput(id: StreamStepId, d: Record<string, unknown>): React.ReactNode {
  if (id === 'normalize') {
    const audienceTags = Array.isArray(d.audienceTags) ? (d.audienceTags as string[]) : [];
    return (
      <Stack spacing={0.75}>
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.06 }}>
          Instruction
        </Typography>
        <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
          {String(d.instructionPreview ?? '')}
          {String(d.instructionPreview ?? '').length >= 160 ? '…' : ''}
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Chip size="small" label={`Intent: ${String(d.intent ?? '')}`} variant="outlined" />
          <Chip size="small" label={`Tone: ${String(d.tone ?? '')}`} variant="outlined" />
          <Chip size="small" label={`Length: ${String(d.length ?? '')}`} variant="outlined" />
          {Number(d.briefItems) > 0 ? (
            <Chip size="small" label={`${Number(d.briefItems)} brief items`} color="primary" variant="outlined" />
          ) : null}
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
          {Number(d.keyPointsCount ?? 0)} key points planned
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
          Draft length: {Number(d.charCount ?? 0)} characters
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
          {ok ? 'Checks passed.' : 'Review notes'}
        </Typography>
        {!ok && issues.length > 0
          ? issues.map((iss) => (
              <Typography key={iss} variant="caption" color="text.secondary">
                {iss}
              </Typography>
            ))
          : null}
      </Stack>
    );
  }
  return null;
}

export type DocumentsAgentPipelineViewProps = {
  workspaceId: string;
  sessionId: string;
  instruction: string;
  intent: string;
  settings: DocumentGenerateSettings;
  brief: PostBrief;
  onBack: () => void;
  fullscreen?: boolean;
};

export function DocumentsAgentPipelineView({
  workspaceId,
  sessionId,
  instruction,
  intent,
  settings,
  brief,
  onBack,
  fullscreen = true,
}: DocumentsAgentPipelineViewProps) {
  const theme = useTheme();
  const abortRef = React.useRef<AbortController | null>(null);
  const activityScrollRef = React.useRef<HTMLDivElement | null>(null);
  const postTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const [runId, setRunId] = React.useState<string | null>(null);
  const [steps, setSteps] = React.useState(initialStepMap);
  const [streamError, setStreamError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<{
    runId: string;
    postText: string;
    validation: { ok: boolean; issues: string[] };
  } | null>(null);
  const [feed, setFeed] = React.useState<FeedBlock[]>([]);
  const [livePostText, setLivePostText] = React.useState('');
  const [started, setStarted] = React.useState(false);

  React.useEffect(() => {
    abortRef.current = new AbortController();
    const ac = abortRef.current;
    setSteps(initialStepMap());
    setStreamError(null);
    setDone(null);
    setFeed([]);
    setLivePostText('');
    setStarted(false);

    const mark = (id: DocumentsPipelineStepId, status: StepState, detail?: Record<string, unknown>) => {
      setSteps((prev) => ({
        ...prev,
        [id]: { status, detail: detail ?? prev[id]?.detail },
      }));
    };

    const markStream = (streamStep: StreamStepId, status: StepState, detail?: Record<string, unknown>) => {
      const docStep = STREAM_TO_DOC_STEP[streamStep];
      mark(docStep, status, detail);
    };

    const onEvent = (evt: PostGenerationStreamEvent) => {
      if (evt.type === 'run') {
        setRunId(evt.runId);
        setFeed((prev) => [
          ...prev,
          {
            id: `run-${evt.runId}`,
            title: 'Session started',
            content: (
              <Typography variant="body2" color="text.secondary">
                Repurposing your documents into a LinkedIn post. Agent steps and notes appear here.
              </Typography>
            ),
          },
        ]);
        return;
      }
      if (evt.type === 'post_text_preview') {
        setLivePostText(evt.text);
        return;
      }
      if (evt.type === 'step') {
        const docStep = STREAM_TO_DOC_STEP[evt.step];
        if (evt.status === 'started') {
          markStream(evt.step, 'active', evt.detail);
        }
        if (evt.status === 'completed') {
          markStream(evt.step, 'complete', evt.detail);
          setFeed((prev) => [
            ...prev,
            {
              id: `${evt.step}-${Date.now()}`,
              title: `${DOCUMENTS_PIPELINE_STEPS.find((s) => s.id === docStep)?.title ?? evt.step} — complete`,
              content: formatStreamStepOutput(evt.step, evt.detail ?? {}),
            },
          ]);
        }
        if (evt.status === 'failed') {
          markStream(evt.step, 'error', evt.detail);
        }
        return;
      }
      if (evt.type === 'done') {
        setRunId(evt.runId);
        setDone({
          runId: evt.runId,
          postText: evt.final.postText,
          validation: evt.validation,
        });
        setLivePostText(evt.final.postText);
        DOCUMENTS_PIPELINE_STEPS.forEach((s) => mark(s.id, 'complete'));
        emitToast('Your post is ready.', 'success');
        return;
      }
      if (evt.type === 'error') {
        setStreamError(evt.message);
        emitToast(evt.message, 'error');
      }
    };

    const run = async () => {
      try {
        setStarted(true);
        await consumeContentRepurposeGenerateStream(
          workspaceId,
          sessionId,
          { instruction, intent, settings, brief },
          onEvent,
          { signal: ac.signal }
        );
      } catch (e: unknown) {
        if ((e as Error).name === 'AbortError') return;
        const msg = e instanceof Error ? e.message : 'Generation failed. Please try again.';
        setStreamError(msg);
        emitToast(msg, 'error');
      }
    };

    void run();
    return () => ac.abort();
  }, [brief, instruction, intent, sessionId, settings, workspaceId]);

  const activeStepId = (Object.keys(steps) as DocumentsPipelineStepId[]).find(
    (id) => steps[id]?.status === 'active'
  );
  const activeStepTitle = activeStepId
    ? DOCUMENTS_PIPELINE_STEPS.find((s) => s.id === activeStepId)?.title
    : null;
  const pipelineRunning = started && !done && !streamError;
  const waitingForFirstStep =
    pipelineRunning &&
    !activeStepId &&
    DOCUMENTS_PIPELINE_STEPS.every((s) => steps[s.id]?.status === 'pending');

  const shimmerLabel =
    pipelineRunning && activeStepTitle
      ? `${activeStepTitle} is working…`
      : pipelineRunning && waitingForFirstStep
        ? 'Connecting to agents…'
        : null;

  const postBody = done?.postText ?? livePostText ?? '';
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
        p: done ? 0 : { xs: 2, sm: 3 },
      }
    : undefined;

  const panelMaxHeight = fullscreen ? '100%' : { md: 'min(70vh, 720px)' };

  if (done?.runId) {
    return (
      <Box sx={rootSx}>
        {streamError ? (
          <Alert severity="error" sx={{ m: 2, flexShrink: 0 }} onClose={() => setStreamError(null)}>
            {streamError}
          </Alert>
        ) : null}
        <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <TextPostEditorPreviewView
            workspaceId={workspaceId}
            runId={done.runId}
            initialQualityReview={null}
            initialPostText={done.postText}
            validation={done.validation}
            onBackToInputs={onBack}
          />
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={rootSx}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.5}
        flexWrap="wrap"
        useFlexGap
        sx={{ mb: 2, flexShrink: 0 }}
      >
        <IconButton onClick={onBack} aria-label="Back to form" edge="start" size="small">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="subtitle1" fontWeight={700} sx={{ flex: 1, minWidth: 160 }}>
          Repurpose Documents → LinkedIn Post
        </Typography>
        {runId ? (
          <Chip size="small" label={`Run ${runId.slice(0, 8)}…`} variant="outlined" color="primary" />
        ) : null}
        <Button variant="outlined" size="small" onClick={onBack}>
          Back to edit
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
            Generated post
          </Typography>
          {showPostShimmer ? (
            <Box sx={{ mb: 1 }}>
              <Shimmer as="span" className="text-[0.875rem] leading-relaxed font-[inherit]" duration={2.2}>
                Your post will appear here as the writer drafts it…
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
            placeholder="Waiting for the LinkedIn writer…"
            sx={{ flex: 1, '& textarea': { fontFamily: 'inherit', lineHeight: 1.55 } }}
          />
          <Stack direction="row" spacing={2} justifyContent="flex-end" flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
            <Button
              startIcon={<ContentCopyIcon />}
              variant="contained"
              size="small"
              disabled={!postBody.trim()}
              onClick={async () => {
                if (!postBody.trim() || typeof navigator === 'undefined' || !navigator.clipboard) return;
                try {
                  await navigator.clipboard.writeText(postBody);
                  emitToast('Copied to clipboard.', 'success');
                } catch {
                  emitToast('Copy failed. Select the text manually.', 'error');
                }
              }}
            >
              Copy text
            </Button>
          </Stack>
        </Box>

        <Box
          sx={(t) => ({
            width: { xs: '100%', md: 320 },
            flexShrink: 0,
            borderRadius: 2,
            p: 2,
            border: `1px solid ${alpha(t.palette.primary.main, 0.45)}`,
            background:
              t.palette.mode === 'dark'
                ? alpha(t.palette.primary.main, 0.1)
                : alpha(t.palette.primary.main, 0.06),
            maxHeight: panelMaxHeight,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          })}
        >
          <Typography variant="overline" sx={{ color: 'primary.main', letterSpacing: 0.08, fontWeight: 700 }}>
            Agent process
          </Typography>
          <Stack spacing={0} sx={{ mt: 1.5, flexShrink: 0 }}>
            {DOCUMENTS_PIPELINE_STEPS.map((def, index) => {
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
                    borderBottom: index < DOCUMENTS_PIPELINE_STEPS.length - 1 ? 1 : 0,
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
            Pipeline activity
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
