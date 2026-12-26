'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { buildFromScratchPostPayload } from '@/services/postGenerationFromScratch';
import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import { emitToast } from '@/utils/toastEvents';
import { getContentPlan } from '@/services/contentPlanningApi';
import { mapApiContentPlanDetail } from '@/app/(dashboard)/content-planning/planApiMappers';
import { IDEA_INPUT_EXAMPLE, IDEA_INPUT_PROMPT } from './textPostConstants';
import { AudienceField, PostLengthField, ToneField } from './GenerationSettingFields';
import { TextPostAgentPipelineView } from './TextPostAgentPipelineView';
import { PostGenerationHistoryPanel } from './PostGenerationHistoryPanel';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from './postGenerationRoutes';
import { SparklesIcon } from 'lucide-react';
import { PageTitle } from '@/components/layout/PageTitle';
import { Button } from '@/components/ui/button';

type UiPhase = 'form' | 'agents';

function IdeaInputSection({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const showHint = !value.trim();

  return (
    <div className="flex flex-col rounded-xl border bg-card p-4 text-card-foreground shadow-none sm:p-5">
      <p className="text-xs mb-3 font-semibold uppercase text-left">Your Idea</p>

      <div className="grid flex-1 rounded-lg min-h-55 border border-primary/10 bg-primary/5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        {showHint ? (
          <div className="col-start-1 row-start-1 px-4.5 py-4 pointer-events-none">
            <p className="text-muted-foreground text-base text-left">{IDEA_INPUT_PROMPT}</p>
            <p className="mt-5 text-muted-foreground/75 text-sm text-left">
              <span className="font-medium text-muted-foreground">Example:</span>{' '}
              {IDEA_INPUT_EXAMPLE}
            </p>
          </div>
        ) : null}

        <textarea
          className="z-1 col-start-1 row-start-1 block size-full min-h-55 p-4.5 border-0 outline-none resize-y bg-transparent text-foreground text-base leading-relaxed"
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
  const [historyRefreshToken, setHistoryRefreshToken] = React.useState(0);

  const [idea, setIdea] = React.useState('');
  const [tone, setTone] = React.useState('professional');
  const [length, setLength] = React.useState('medium');
  const [audienceTags, setAudienceTags] = React.useState<string[]>([]);

  // Coming from a content plan: its item is the idea, and gets the post
  const planId = searchParams.get('planId');
  const planItemId = searchParams.get('planItemId') ?? undefined;
  React.useEffect(() => {
    if (!workspaceId || !planId || !planItemId) return;
    let cancelled = false;
    getContentPlan(workspaceId, planId).then(
      ({ plan }) => {
        const item = mapApiContentPlanDetail(plan).items.find(({ id }) => id === planItemId);
        if (cancelled || !item) return;
        // What the user already typed stays
        setIdea((present) => present || [item.title, item.description].filter(Boolean).join('\n\n'));
      },
      () => !cancelled && emitToast('The content plan item could not be loaded. Please describe your idea.', 'warning'),
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, planId, planItemId]);

  /** Fullscreen chrome (no sidebar / top bar / breadcrumbs) while generating. */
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
    setAgentPayload(payload);
    setStreamKey((k) => k + 1);
    setPhase('agents');
  };

  const handleBackFromAgents = () => {
    setPhase('form');
    setHistoryRefreshToken((t) => t + 1);
  };

  if (phase === 'agents' && agentPayload && workspaceId) {
    return (
      <div className="flex-1 min-h-0 h-full w-full max-w-full flex flex-col overflow-hidden">
        <TextPostAgentPipelineView
          key={streamKey}
          workspaceId={workspaceId}
          payload={agentPayload}
          onBack={handleBackFromAgents}
          fullscreen
          planItemId={planItemId}
        />
      </div>
    );
  }

  const historySection = workspaceId ? (
    <PostGenerationHistoryPanel workspaceId={workspaceId} refreshToken={historyRefreshToken} />
  ) : (
    <div className="border bg-card text-card-foreground p-4 rounded-xl">
      <p className="text-sm text-muted-foreground leading-relaxed text-left">
        Select a workspace to see generation history.
      </p>
    </div>
  );

  return (
    <div className="w-full">
      <PageTitle
        className="mb-5"
        title="Generate Post From Scratch"
        description="Describe your idea and fine-tune how the post should read."
      />

      <div className="w-full">
        <div className="flex flex-col @4xl/page:flex-row gap-6 @6xl/page:gap-8 @4xl/page:items-start w-full">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-6 @min-[100rem]/page:grid-cols-2">
            <IdeaInputSection value={idea} onChange={setIdea} />

            <div className="border text-card-foreground p-5 sm:p-6 rounded-xl bg-card">
              <h6 className="text-base font-medium mb-5 text-left">Generation Settings</h6>

              <div className="flex flex-col gap-6">
                <PostLengthField value={length} onChange={setLength} />
                <ToneField value={tone} onChange={setTone} />
                <AudienceField tags={audienceTags} onChange={setAudienceTags} />
              </div>
            </div>

            <div className="col-span-full">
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
            <div className="block @4xl/page:hidden mt-2">{historySection}</div>
          </div>

          <div className="w-full @4xl/page:w-80 @6xl/page:w-95 @min-[100rem]/page:w-110 shrink-0 hidden @4xl/page:block sticky top-4 self-start max-h-[calc(100svh-6rem)]">
            {historySection}
          </div>
        </div>
      </div>
    </div>
  );
}
