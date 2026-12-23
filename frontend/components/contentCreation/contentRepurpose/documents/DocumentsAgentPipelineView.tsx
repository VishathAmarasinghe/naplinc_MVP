'use client';

import * as React from 'react';
import { Loader, Shimmer } from '@/components/ai';
import { TextPostEditorPreviewView } from '@/components/contentCreation/TextPostEditorPreviewView';
import { emitToast } from '@/utils/toastEvents';
import { consumeContentRepurposeGenerateStream } from '@/services/contentRepurposeStream';
import type { StreamStepId, PostGenerationStreamEvent } from '@/services/postGenerationStream';
import type { DocumentGenerateSettings, PostBrief } from './documentsTypes';
import {
  DOCUMENTS_PIPELINE_STEPS,
  type DocumentsPipelineStepId,
} from './documentsGeneratePipeline';
import { ArrowLeftIcon, CircleAlertIcon, CircleCheckIcon, CopyIcon, XIcon } from 'lucide-react';
import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const STREAM_TO_DOC_STEP: Record<StreamStepId, DocumentsPipelineStepId> = {
  normalize: 'intake',
  brief: 'strategy',
  writer: 'writer',
  validate: 'validate',
};

type StepState = 'pending' | 'active' | 'complete' | 'error';

function initialStepMap(): Record<
  DocumentsPipelineStepId,
  { status: StepState; detail?: Record<string, unknown> }
> {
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
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground uppercase">Instruction</span>
        <p className="text-sm italic">
          {String(d.instructionPreview ?? '')}
          {String(d.instructionPreview ?? '').length >= 160 ? '…' : ''}
        </p>
        <div className="flex gap-2 flex-wrap">
          <Badge variant="outline">{`Intent: ${String(d.intent ?? '')}`}</Badge>
          <Badge variant="outline">{`Tone: ${String(d.tone ?? '')}`}</Badge>
          <Badge variant="outline">{`Length: ${String(d.length ?? '')}`}</Badge>
          {Number(d.briefItems) > 0 ? (
            <Badge
              variant="outline"
              className="border-primary/40 text-primary"
            >{`${Number(d.briefItems)} brief items`}</Badge>
          ) : null}
          {audienceTags.map((tag) => (
            <Badge variant="outline" className="border-primary/40 text-primary" key={tag}>
              {tag}
            </Badge>
          ))}
        </div>
      </div>
    );
  }
  if (id === 'brief') {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{String(d.workingTitle ?? '')}</p>
        <p className="text-sm text-muted-foreground">{String(d.oneLine ?? '')}</p>
        <span className="text-xs text-muted-foreground">
          {Number(d.keyPointsCount ?? 0)} key points planned
        </span>
      </div>
    );
  }
  if (id === 'writer') {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground uppercase">Opening Line</span>
        <p className="text-sm font-medium">{String(d.hookPreview ?? '')}</p>
        <span className="text-xs text-muted-foreground">
          Draft length: {Number(d.charCount ?? 0)} characters
        </span>
      </div>
    );
  }
  if (id === 'validate') {
    const ok = Boolean(d.ok);
    const issues = Array.isArray(d.issues) ? (d.issues as string[]) : [];
    return (
      <div className="flex flex-col gap-1">
        <p className={cn('text-sm font-medium', ok ? 'text-success' : 'text-warning')}>
          {ok ? 'Checks passed.' : 'Review notes'}
        </p>
        {!ok && issues.length > 0
          ? issues.map((iss) => (
              <span className="text-xs text-muted-foreground" key={iss}>
                {iss}
              </span>
            ))
          : null}
      </div>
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

    const mark = (
      id: DocumentsPipelineStepId,
      status: StepState,
      detail?: Record<string, unknown>,
    ) => {
      setSteps((prev) => ({
        ...prev,
        [id]: { status, detail: detail ?? prev[id]?.detail },
      }));
    };

    const markStream = (
      streamStep: StreamStepId,
      status: StepState,
      detail?: Record<string, unknown>,
    ) => {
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
              <p className="text-sm text-muted-foreground">
                Repurposing your documents into a LinkedIn post. Agent steps and notes appear here.
              </p>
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
          { signal: ac.signal },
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
    (id) => steps[id]?.status === 'active',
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

  const rootClassName = cn(
    // On phones the panels stack and the page scrolls; from `md` they share the window height.
    fullscreen && 'flex h-full min-h-0 flex-1 flex-col overflow-auto md:overflow-hidden',
    // The editor preview is edge to edge; the pipeline run keeps its padding.
    fullscreen && !done && 'page-gutter py-4 sm:py-6',
  );
  const panelMaxHeight = fullscreen ? 'md:max-h-full' : 'md:max-h-[min(70vh,720px)]';

  if (done?.runId) {
    return (
      <div className={rootClassName}>
        {streamError ? (
          <Alert variant="destructive" className="m-4 shrink-0">
            <CircleAlertIcon />
            <AlertDescription>{streamError}</AlertDescription>
            <AlertAction>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Dismiss"
                onClick={() => setStreamError(null)}
              >
                <XIcon />
              </Button>
            </AlertAction>
          </Alert>
        ) : null}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          <TextPostEditorPreviewView
            workspaceId={workspaceId}
            runId={done.runId}
            initialQualityReview={null}
            initialPostText={done.postText}
            validation={done.validation}
            onBackToInputs={onBack}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={rootClassName}>
      <div className="flex gap-3 items-center flex-wrap mb-4 shrink-0">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back to form">
          <ArrowLeftIcon />
        </Button>
        <h6 className="text-base font-semibold flex-1 min-w-40">
          Repurpose Documents → LinkedIn Post
        </h6>
        {runId ? (
          <Badge
            variant="outline"
            className="border-primary/40 text-primary"
          >{`Run ${runId.slice(0, 8)}…`}</Badge>
        ) : null}
        <Button variant="outline" size="sm" onClick={onBack}>
          Back to edit
        </Button>
      </div>

      {streamError ? (
        <Alert variant="destructive" className="mb-4">
          <CircleAlertIcon />
          <AlertDescription>{streamError}</AlertDescription>
          <AlertAction>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Dismiss"
              onClick={() => setStreamError(null)}
            >
              <XIcon />
            </Button>
          </AlertAction>
        </Alert>
      ) : null}

      <div
        className={cn(
          'flex flex-col md:flex-row gap-6 items-stretch',
          fullscreen ? 'md:min-h-0 md:flex-1 md:overflow-hidden' : 'min-h-90',
        )}
      >
        <div
          className={cn(
            'min-w-0 min-h-0 rounded-xl border p-4 flex flex-col md:flex-1',
            panelMaxHeight,
          )}
        >
          <span className="text-xs font-medium tracking-wide uppercase text-muted-foreground mb-3">
            Generated post
          </span>
          {showPostShimmer ? (
            <div className="mb-2">
              <Shimmer
                as="span"
                className="text-[0.875rem] leading-relaxed font-[inherit]"
                duration={2.2}
              >
                Your post will appear here as the writer drafts it…
              </Shimmer>
            </div>
          ) : null}
          <Textarea
            ref={postTextareaRef}
            readOnly
            aria-label="Generated post"
            className="min-h-80 flex-1 resize-none leading-relaxed"
            value={postBody}
            placeholder="Waiting for the LinkedIn writer…"
          />
          <div className="flex gap-4 justify-end flex-wrap mt-4">
            <Button
              size="sm"
              disabled={!postBody.trim()}
              onClick={async () => {
                if (!postBody.trim() || typeof navigator === 'undefined' || !navigator.clipboard)
                  return;
                try {
                  await navigator.clipboard.writeText(postBody);
                  emitToast('Copied to clipboard.', 'success');
                } catch {
                  emitToast('Copy failed. Select the text manually.', 'error');
                }
              }}
            >
              <CopyIcon data-icon="inline-start" />
              Copy text
            </Button>
          </div>
        </div>

        <div
          className={cn(
            'w-full md:w-72 lg:w-80 2xl:w-100 shrink-0 rounded-xl p-4 border border-primary/45 bg-primary/6 min-h-0 flex flex-col overflow-hidden',
            panelMaxHeight,
          )}
        >
          <span className="text-xs tracking-wide uppercase text-primary font-semibold">
            Agent process
          </span>
          <div className="flex flex-col gap-0 mt-3 shrink-0">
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
                <div
                  className={cn(
                    'flex gap-3 items-center py-3 border-primary/20',
                    index < DOCUMENTS_PIPELINE_STEPS.length - 1 ? 'border-b' : 'border-b-0',
                  )}
                  key={def.id}
                >
                  <div className="w-10 h-10 flex items-center justify-center shrink-0">
                    {isActive ? (
                      <Loader
                        size={28}
                        className="text-primary"
                        aria-label={`${def.title} is working`}
                      />
                    ) : complete ? (
                      <CircleCheckIcon className="size-8 text-primary" />
                    ) : errored ? (
                      <CircleAlertIcon className="size-8 text-destructive" />
                    ) : (
                      <div className="w-7 h-7 rounded-full border-2 border-primary/35" />
                    )}
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <p className="text-sm font-semibold text-primary">{def.title}</p>
                    <span className="text-xs text-muted-foreground">{def.subtitle}</span>
                    <div className="text-xs text-primary font-medium">
                      {isActive ? (
                        <Shimmer as="span" className="text-[0.75rem] font-[inherit]" duration={2}>
                          {statusLine}
                        </Shimmer>
                      ) : (
                        statusLine
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <span className="text-xs tracking-wide uppercase text-primary font-semibold mt-4 block">
            Pipeline activity
          </span>
          <div className="flex-1 overflow-auto pr-1 min-h-0 mt-2" ref={activityScrollRef}>
            <div className="flex flex-col gap-4">
              {feed.map((block) => (
                <div key={block.id}>
                  <h6 className="text-sm font-semibold mb-1.5">{block.title}</h6>
                  {block.content}
                </div>
              ))}
              {shimmerLabel ? (
                <div className="pt-1">
                  <Shimmer as="span" className="text-[0.875rem] font-[inherit]" duration={2.2}>
                    {shimmerLabel}
                  </Shimmer>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
