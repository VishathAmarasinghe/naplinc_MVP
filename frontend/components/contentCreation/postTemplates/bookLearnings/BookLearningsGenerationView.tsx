'use client';

import * as React from 'react';
import { Box } from '@mui/material';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { emitToast } from '@/utils/toastEvents';
import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import { TextPostAgentPipelineView } from '@/components/contentCreation/TextPostAgentPipelineView';
import { PostGenerationHistoryPanel } from '@/components/contentCreation/PostGenerationHistoryPanel';
import {
  isFromScratchImmersiveSearchParams,
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
} from '@/components/contentCreation/postGenerationRoutes';
import type { PostTemplateUiPhase } from '../types';
import { BookLearningsForm } from './BookLearningsForm';
import { buildBookLearningsPostPayload } from './bookLearningsPayload';
import { EMPTY_BOOK_LEARNINGS_FORM } from './bookLearningsTypes';
import { validateBookLearningsForm } from './bookLearningsValidation';
import type { PostTemplateSharedSettings } from '../types';

const DEFAULT_SETTINGS: PostTemplateSharedSettings = {
  tone: 'thoughtful',
  length: 'medium',
  audienceTags: [],
};

export function BookLearningsGenerationView() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setHideChrome } = useLayoutChrome();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;

  const [phase, setPhase] = React.useState<PostTemplateUiPhase>('form');
  const [form, setForm] = React.useState(EMPTY_BOOK_LEARNINGS_FORM);
  const [settings, setSettings] = React.useState<PostTemplateSharedSettings>(DEFAULT_SETTINGS);
  const [touched, setTouched] = React.useState(false);
  const [streamKey, setStreamKey] = React.useState(0);
  const [agentPayload, setAgentPayload] = React.useState<TextPostGenerationPayload | null>(null);
  const [historyRefreshToken, setHistoryRefreshToken] = React.useState(0);

  const validation = React.useMemo(() => validateBookLearningsForm(form), [form]);
  const canGenerate = validation.valid;

  React.useLayoutEffect(() => {
    setHideChrome(phase !== 'form');
  }, [phase, setHideChrome]);

  React.useLayoutEffect(() => {
    const needsImmersive = phase !== 'form';
    const urlSaysImmersive = isFromScratchImmersiveSearchParams(searchParams);
    if (needsImmersive === urlSaysImmersive) return;

    const next = new URLSearchParams(searchParams.toString());
    if (needsImmersive) {
      next.set(FROM_SCRATCH_IMMERSIVE_PARAM, FROM_SCRATCH_IMMERSIVE_VALUE);
      next.delete('view');
    } else {
      next.delete(FROM_SCRATCH_IMMERSIVE_PARAM);
      next.delete('view');
    }
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [phase, pathname, router, searchParams]);

  React.useEffect(() => {
    return () => setHideChrome(false);
  }, [setHideChrome]);

  const handleGenerate = () => {
    setTouched(true);
    if (!workspaceId) {
      emitToast('Select a workspace before generating a post.', 'warning');
      return;
    }
    if (!canGenerate) return;

    const payload = buildBookLearningsPostPayload(form, settings);
    setAgentPayload(payload);
    setStreamKey((k) => k + 1);
    setPhase('agents');
  };

  const handleBackFromAgents = () => {
    setPhase('form');
    setHistoryRefreshToken((t) => t + 1);
  };

  const historyPanel = workspaceId ? (
    <PostGenerationHistoryPanel
      workspaceId={workspaceId}
      refreshToken={historyRefreshToken}
    />
  ) : null;

  if (phase === 'agents' && agentPayload && workspaceId) {
    return (
      <Box sx={{ flex: 1, minHeight: 0, height: '100%', width: '100%', display: 'flex', flexDirection: 'column' }}>
        <TextPostAgentPipelineView
          key={streamKey}
          workspaceId={workspaceId}
          payload={agentPayload}
          onBack={handleBackFromAgents}
          fullscreen
        />
      </Box>
    );
  }

  return (
    <BookLearningsForm
      form={form}
      settings={settings}
      validation={touched ? validation : { valid: canGenerate, errors: {} }}
      onFormChange={setForm}
      onSettingsChange={setSettings}
      onGenerate={handleGenerate}
      generateDisabled={!canGenerate}
      historyPanel={historyPanel}
    />
  );
}
