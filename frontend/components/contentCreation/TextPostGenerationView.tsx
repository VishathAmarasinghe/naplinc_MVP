'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { buildFromScratchPostPayload } from '@/services/postGenerationFromScratch';
import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import { emitToast } from '@/utils/toastEvents';
import { APIService } from '@/services/api';
import { IDEA_INPUT_EXAMPLE, IDEA_INPUT_PROMPT } from './textPostConstants';
import { AudienceField, PostLengthField, ToneField } from './GenerationSettingFields';
import { TextPostAgentPipelineView } from './TextPostAgentPipelineView';
import { TextPostEditorPreviewView } from './TextPostEditorPreviewView';
import { PostGenerationHistoryPanel } from './PostGenerationHistoryPanel';
import { postGenerationService } from '@/services/postGenerationService';
import type { SavedRunPreviewState } from './postGenerationHistoryUtils';
import { deriveFormDefaultsFromSavedRun, previewFromSavedRun } from './postGenerationHistoryUtils';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from './postGenerationRoutes';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

type UiPhase = 'form' | 'agents' | 'preview';

function IdeaInputSection({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const showHint = !value.trim();

  return (
    <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
      <p className="text-xs mb-3 font-semibold uppercase text-left">Your Idea</p>

      <div className="relative rounded-lg min-h-55 border border-primary/10 bg-primary/5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        {showHint ? (
          <div className="absolute inset-0 px-4.5 py-4 pointer-events-none z-0">
            <p className="text-muted-foreground text-base text-left">{IDEA_INPUT_PROMPT}</p>
            <p className="mt-5 text-muted-foreground/75 text-sm text-left">
              <span className="font-medium text-muted-foreground">Example:</span>{' '}
              {IDEA_INPUT_EXAMPLE}
            </p>
          </div>
        ) : null}

        <textarea
          className="relative z-1 block w-full min-h-55 p-4.5 border-0 outline-none resize-y bg-transparent text-foreground text-base leading-relaxed"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label="Your idea"
          placeholder={showHint ? undefined : IDEA_INPUT_PROMPT}
        />
      </div>
    </div>
  );
}

export function TextPostGenerationView() {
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
          emitToast(
            'This run cannot be opened — it may still be generating or ended without output.',
            'info',
          );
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
    [workspaceId],
  );

  if (phase === 'preview' && workspaceId && previewState) {
    return (
      <div className="flex-1 min-h-0 min-w-0 h-full w-full max-w-full flex flex-col overflow-hidden">
        <TextPostEditorPreviewView
          key={previewState.runId}
          workspaceId={workspaceId}
          runId={previewState.runId}
          initialQualityReview={previewState.initialQualityReview ?? null}
          initialPostText={previewState.initialPostText}
          validation={previewState.validation}
          onBackToInputs={handleBackFromSavedPreview}
        />
      </div>
    );
  }

  if (phase === 'agents' && agentPayload && workspaceId) {
    return (
      <div className="flex-1 min-h-0 h-full w-full max-w-full flex flex-col overflow-hidden">
        <TextPostAgentPipelineView
          key={streamKey}
          workspaceId={workspaceId}
          payload={agentPayload}
          onBack={handleBackFromAgents}
          fullscreen
          onPipelineComplete={handlePipelineComplete}
        />
      </div>
    );
  }

  const historySection = workspaceId ? (
    <PostGenerationHistoryPanel
      workspaceId={workspaceId}
      refreshToken={historyRefreshToken}
      onReadyOpenPreview={handleOpenHistoryRun}
    />
  ) : (
    <div className="border bg-card text-card-foreground p-4 rounded-xl">
      <p className="text-sm text-muted-foreground leading-relaxed text-left">
        Select a workspace to see generation history.
      </p>
    </div>
  );

  return (
    <div className="w-full">
      {/*
        lg+: hero title/subtitle flush left across the content pane; form + history centered as one band below.
        md and down: hero + columns share one left-aligned capped width so edges line up.
      */}
      <div className="flex flex-col gap-2 mb-5 items-start text-left w-full max-w-full md:max-w-[min(1180px,calc(100vw_-_160px))] lg:max-w-none mx-0 md:mx-0 lg:mx-0">
        <h1 className="text-xl tracking-tight font-medium text-left">Generate Post From Scratch</h1>
        <p className="text-sm text-muted-foreground leading-relaxed text-left">
          Describe your idea and fine-tune how the post should read.
        </p>
      </div>

      <div className="w-full max-w-full md:max-w-[min(1180px,calc(100vw_-_160px))] lg:max-w-[min(1240px,calc(100vw_-_168px))] xl:max-w-[min(1380px,calc(100vw_-_176px))] mx-0 md:mx-0 lg:mx-auto">
        <div className="flex flex-col md:flex-row gap-6 md:gap-8 md:items-start w-full">
          <div className="flex flex-col gap-6 flex-1 min-w-0">
            <IdeaInputSection value={idea} onChange={setIdea} />

            <div className="border text-card-foreground p-5 sm:p-6 rounded-xl bg-card">
              <h6 className="text-base font-medium mb-5 text-left">Generation Settings</h6>

              <div className="flex flex-col gap-6">
                <PostLengthField value={length} onChange={setLength} />
                <ToneField value={tone} onChange={setTone} />
                <AudienceField tags={audienceTags} onChange={setAudienceTags} />
              </div>
            </div>

            <div>
              <Button
                size="lg"
                className="min-w-50"
                onClick={handleStartAgents}
                disabled={!idea.trim()}
              >
                <SparklesIcon data-icon="inline-start" />
                Generate Post
              </Button>
            </div>

            {/* History below form on small screens */}
            <div className="block md:hidden mt-2">{historySection}</div>
          </div>

          <div className="w-full md:w-87 xl:w-95 shrink-0 hidden md:block sticky top-4 self-start md:max-h-[calc(100vh_-_112px)] xl:max-h-[calc(100vh_-_104px)]">
            {historySection}
          </div>
        </div>
      </div>
    </div>
  );
}
