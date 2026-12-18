'use client';

import * as React from 'react';
import { Box } from '@mui/material';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { emitToast } from '@/utils/toastEvents';
import { APIService } from '@/services/api';
import {
  addContentRepurposeNotes,
  createContentRepurposeSession,
  getContentRepurposeSession,
  startContentRepurposeAnalysis,
  updateContentRepurposeBrief,
} from '@/services/contentRepurposeApi';
import type { ContentRepurposeSessionDTO } from '@/services/contentRepurposeTypes';
import type { AnalysisStepId } from '@/services/contentRepurposeTypes';
import {
  consumeContentRepurposeAnalyzeStream,
  consumeContentRepurposeChatStream,
} from '@/services/contentRepurposeStream';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from '@/components/contentCreation/postGenerationRoutes';
import { EMPTY_POST_BRIEF } from '../documents/documentsTypes';
import type { PostBriefItemKind } from '../documents/documentsTypes';
import {
  addToPostBrief,
  composeInstructionFromBrief,
  removeBriefItem,
  clearBriefDirection,
  suggestIntentFromBrief,
} from '../documents/postBriefHelpers';
import { nanoid } from 'nanoid';
import type { SessionFileInfo } from '../shared/repurposeSessionTypes';
import type {
  DocumentChatMessage,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
  NotesPhase,
  NotesInputItem,
} from './notesTypes';
import { NotesInputPhase } from './NotesInputPhase';
import { NotesAnalysisProgress } from './NotesAnalysisProgress';
import { NotesIntelligencePhase } from './NotesIntelligencePhase';
import { NotesGenerateStep } from './NotesGenerateStep';
import { DocumentsAgentPipelineView } from '../documents/DocumentsAgentPipelineView';
import { NOTES_SESSION_QUERY_PARAM, NOTES_MIN_CHARS } from './notesConstants';
import {
  applyBackendStepToNotesSteps,
  createInitialNotesAnalysisSteps,
  syncNotesStepsFromBackendStep,
} from './notesAnalyzeSteps';
import { RepurposeLatestSessionCard } from '../shared/RepurposeLatestSessionCard';
import { normalizeDocumentUnderstanding } from '../shared/understandingPoints';
import { openRepurposeSession } from '../shared/repurposeOpenSession';

const DEFAULT_GENERATE_SETTINGS: DocumentGenerateSettings = {
  tone: 'professional',
  length: 'medium',
  audienceTags: [],
};

type NotesGenerateUiPhase = 'form' | 'pipeline';

export function NotesRepurposeView() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setHideChrome } = useLayoutChrome();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;

  const [phase, setPhase] = React.useState<NotesPhase>('compose');
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState<NotesInputItem[]>(() => [
    { id: nanoid(), title: '', body: '' },
  ]);
  const [sessionFiles, setSessionFiles] = React.useState<SessionFileInfo[]>([]);
  const [analysisSteps, setAnalysisSteps] = React.useState(createInitialNotesAnalysisSteps);
  const [analysisLabel, setAnalysisLabel] = React.useState<string | null>(null);
  const [understanding, setUnderstanding] = React.useState<DocumentUnderstanding | null>(null);
  const [postBrief, setPostBrief] = React.useState<PostBrief>(EMPTY_POST_BRIEF);
  const [noteDraft, setNoteDraft] = React.useState('');
  const [chatMessages, setChatMessages] = React.useState<DocumentChatMessage[]>([]);
  const [chatLoading, setChatLoading] = React.useState(false);
  const [instruction, setInstruction] = React.useState('');
  const [intent, setIntent] = React.useState('Thought leadership');
  const [generateSettings, setGenerateSettings] =
    React.useState<DocumentGenerateSettings>(DEFAULT_GENERATE_SETTINGS);
  const [generateUiPhase, setGenerateUiPhase] = React.useState<NotesGenerateUiPhase>('form');
  const [pipelineKey, setPipelineKey] = React.useState(0);
  const chatAbortRef = React.useRef<AbortController | null>(null);
  const phaseRef = React.useRef(phase);
  phaseRef.current = phase;

  const immersiveActive = phase === 'intelligence' || phase === 'generate';

  const noteCount =
    sessionFiles.length > 0 ? sessionFiles.length : notes.filter((n) => n.body.trim().length >= NOTES_MIN_CHARS).length;

  const failedSessionNotes = sessionFiles.filter((f) => f.parseStatus === 'failed');

  const applySessionDto = React.useCallback((dto: ContentRepurposeSessionDTO) => {
    setSessionId(dto.id);
    setSessionFiles(
      dto.files.map((f) => ({
        filename: f.filename,
        parseStatus: f.parseStatus,
        parseError: f.parseError,
      }))
    );
    if (dto.understanding) {
      setUnderstanding(
        normalizeDocumentUnderstanding(dto.understanding as unknown as Record<string, unknown>)
      );
    }
    setPostBrief(dto.brief ?? EMPTY_POST_BRIEF);
    setChatMessages(
      dto.chatMessages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        sources: m.sources,
      }))
    );
  }, []);

  const attachAnalyzeStreamRef = React.useRef<(sid: string) => void>(() => {});

  const openActiveSession = React.useCallback(
    (id: string) => {
      void openRepurposeSession({
        workspaceId,
        sessionId: id,
        pathname,
        searchParams,
        router,
        sessionQueryParam: NOTES_SESSION_QUERY_PARAM,
        applySessionDto,
        onReady: (dto) => {
          setUnderstanding(
            normalizeDocumentUnderstanding(
              dto.understanding as unknown as Record<string, unknown>
            )
          );
          setPhase('intelligence');
        },
        onAnalyzing: (dto, sid) => {
          setPhase('analyzing');
          setSessionId(sid);
          setAnalysisSteps(syncNotesStepsFromBackendStep(dto.analysisStep));
          setAnalysisLabel('Resuming analysis…');
          attachAnalyzeStreamRef.current(sid);
        },
        onFailed: (dto) => {
          emitToast(dto.analysisError || 'Notes analysis failed.', 'error');
          setPhase('compose');
          setSessionId(null);
        },
      });
    },
    [applySessionDto, pathname, router, searchParams, workspaceId]
  );

  React.useLayoutEffect(() => {
    setHideChrome(immersiveActive);
  }, [immersiveActive, setHideChrome]);

  React.useLayoutEffect(() => {
    const needsImmersive = immersiveActive;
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
  }, [immersiveActive, pathname, router, searchParams]);

  React.useEffect(() => {
    return () => setHideChrome(false);
  }, [setHideChrome]);

  const handleAnalyzeStreamEvent = React.useCallback((evt: import('@/services/contentRepurposeTypes').ContentRepurposeAnalyzeEvent) => {
    if (evt.type === 'heartbeat' && evt.step === 'processing') {
      setAnalysisLabel('Processing your notes…');
      return;
    }
    if (evt.type === 'step') {
      if (evt.step === 'themes' && evt.status === 'started' && evt.detail?.filename) {
        setAnalysisLabel(
          `Analyzing note ${evt.detail.fileIndex} of ${evt.detail.fileCount}: ${evt.detail.filename}`
        );
      }
      if (evt.step === 'processing' && evt.status === 'started') {
        setAnalysisLabel('Processing your notes…');
      }
      setAnalysisSteps((prev) =>
        applyBackendStepToNotesSteps(prev, evt.step as AnalysisStepId, evt.status)
      );
    }
  }, []);

  const runAnalyzeStream = React.useCallback(
    async (sid: string): Promise<DocumentUnderstanding | null> => {
      if (!workspaceId) return null;
      let resolvedUnderstanding: DocumentUnderstanding | null = null;
      let streamError: Error | null = null;

      const streamDone = consumeContentRepurposeAnalyzeStream(
        workspaceId,
        sid,
        (evt) => {
          handleAnalyzeStreamEvent(evt);
          if (evt.type === 'done') resolvedUnderstanding = evt.understanding;
          if (evt.type === 'error') streamError = new Error(evt.message);
        }
      );

      await streamDone;
      if (streamError) throw streamError;
      return resolvedUnderstanding;
    },
    [handleAnalyzeStreamEvent, workspaceId]
  );

  const attachAnalyzeStream = React.useCallback(
    (sid: string) => {
      void (async () => {
        try {
          const resolved = await runAnalyzeStream(sid);
          if (phaseRef.current !== 'analyzing') return;
          if (!resolved) return;
          setUnderstanding(
            normalizeDocumentUnderstanding(resolved as unknown as Record<string, unknown>)
          );
          if (!workspaceId) return;
          const refreshed = await getContentRepurposeSession(workspaceId, sid);
          applySessionDto(refreshed);
          setPhase('intelligence');
          emitToast('Notes analyzed. Add insights to your post brief when ready.', 'success');
        } catch (e: unknown) {
          if (phaseRef.current === 'analyzing') {
            emitToast(APIService.getErrorMessage(e), 'error');
            setPhase('compose');
            setSessionId(null);
          }
        }
      })();
    },
    [applySessionDto, runAnalyzeStream, workspaceId]
  );

  attachAnalyzeStreamRef.current = attachAnalyzeStream;

  const resumeSessionId = searchParams.get(NOTES_SESSION_QUERY_PARAM);

  React.useEffect(() => {
    if (!workspaceId || !resumeSessionId) return;
    let cancelled = false;

    void (async () => {
      try {
        const dto = await getContentRepurposeSession(workspaceId, resumeSessionId);
        if (cancelled) return;
        applySessionDto(dto);

        if (dto.status === 'READY' && dto.understanding) {
          setUnderstanding(
            normalizeDocumentUnderstanding(dto.understanding as unknown as Record<string, unknown>)
          );
          setPhase('intelligence');
          return;
        }

        if (dto.status === 'ANALYZING') {
          setPhase('analyzing');
          setSessionId(resumeSessionId);
          setAnalysisSteps(syncNotesStepsFromBackendStep(dto.analysisStep));
          setAnalysisLabel('Resuming analysis…');
          attachAnalyzeStream(resumeSessionId);
          return;
        }

        if (dto.status === 'FAILED') {
          emitToast(dto.analysisError || 'Notes analysis failed.', 'error');
          setPhase('compose');
          setSessionId(null);
        }
      } catch (e: unknown) {
        if (!cancelled) emitToast(APIService.getErrorMessage(e), 'error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySessionDto, attachAnalyzeStream, resumeSessionId, workspaceId]);

  React.useEffect(() => {
    if (!workspaceId || !sessionId || phase !== 'intelligence') return;
    const timer = window.setTimeout(() => {
      void updateContentRepurposeBrief(workspaceId, sessionId, postBrief).catch(() => {
        /* non-blocking */
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [postBrief, workspaceId, sessionId, phase]);

  const handleAddToBrief = React.useCallback(
    (kind: PostBriefItemKind, text: string, sourceLabel: string) => {
      setPostBrief((prev) => {
        const { brief, added } = addToPostBrief(prev, kind, text, sourceLabel);
        if (added) emitToast('Added to post brief', 'success');
        else emitToast('Already in your brief', 'info');
        return brief;
      });
    },
    []
  );

  const handleAddNoteToBrief = () => {
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    handleAddToBrief('note', trimmed, 'Your note');
    setNoteDraft('');
  };

  const handleAnalyze = async () => {
    const payload = notes
      .map((n) => ({
        title: n.title.trim() || undefined,
        text: n.body.trim(),
      }))
      .filter((n) => n.text.length >= NOTES_MIN_CHARS);

    if (!payload.length || !workspaceId) {
      if (!workspaceId) emitToast('Select a workspace before analyzing notes.', 'warning');
      else emitToast(`Add at least one note with ${NOTES_MIN_CHARS}+ characters.`, 'warning');
      return;
    }

    setUnderstanding(null);
    setPostBrief(EMPTY_POST_BRIEF);
    setChatMessages([]);
    setGenerateUiPhase('form');
    setSessionFiles([]);

    try {
      const { session } = await createContentRepurposeSession(workspaceId, {
        sourceType: 'notes',
        saveToWorkspace: false,
      });

      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set(NOTES_SESSION_QUERY_PARAM, session.id);
      router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });

      setSessionId(session.id);
      setPhase('analyzing');
      setAnalysisSteps(createInitialNotesAnalysisSteps());
      setAnalysisLabel('Creating session…');

      await addContentRepurposeNotes(workspaceId, session.id, payload);

      await startContentRepurposeAnalysis(workspaceId, session.id);
      attachAnalyzeStream(session.id);
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
      setPhase('compose');
      setSessionId(null);
    }
  };

  const handleChatSend = async (text: string, options?: { addUserMessageToBrief?: boolean }) => {
    if (!understanding || chatLoading || !workspaceId || !sessionId) return;

    if (options?.addUserMessageToBrief) {
      handleAddToBrief('note', text, 'From your message');
    }

    chatAbortRef.current?.abort();
    const abort = new AbortController();
    chatAbortRef.current = abort;

    const userMsg: DocumentChatMessage = {
      id: `local-${Date.now()}`,
      role: 'user',
      content: text,
    };
    const assistantPlaceholder: DocumentChatMessage = {
      id: `local-assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
      isStreaming: true,
    };
    setChatMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setChatLoading(true);

    try {
      await consumeContentRepurposeChatStream(
        workspaceId,
        sessionId,
        text,
        (evt) => {
          if (evt.type === 'assistant_delta' && evt.text) {
            setChatMessages((prev) =>
              prev.map((m) =>
                m.id === assistantPlaceholder.id
                  ? { ...m, content: m.content + evt.text, isStreaming: true }
                  : m
              )
            );
          }
          if (evt.type === 'done') {
            const sources = evt.message.sources ?? evt.sources;
            setChatMessages((prev) =>
              prev.map((m) =>
                m.id === assistantPlaceholder.id
                  ? {
                      id: evt.message.id,
                      role: 'assistant',
                      content: evt.message.content,
                      isStreaming: false,
                      sources,
                    }
                  : m
              )
            );
          }
        },
        { signal: abort.signal }
      );
    } catch (e: unknown) {
      if (abort.signal.aborted) return;
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === assistantPlaceholder.id
            ? {
                ...m,
                content: APIService.getErrorMessage(e),
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setChatLoading(false);
      if (chatAbortRef.current === abort) {
        chatAbortRef.current = null;
      }
    }
  };

  const handleContinueToGenerate = () => {
    setInstruction(composeInstructionFromBrief(postBrief));
    setIntent(suggestIntentFromBrief(postBrief));
    setGenerateUiPhase('form');
    setPhase('generate');
    if (workspaceId && sessionId) {
      void updateContentRepurposeBrief(workspaceId, sessionId, postBrief);
    }
  };

  const handleSessionDeleted = React.useCallback(
    (deletedId: string) => {
      const urlSession = searchParams.get(NOTES_SESSION_QUERY_PARAM);
      if (sessionId === deletedId) {
        setSessionId(null);
      }
      if (urlSession === deletedId) {
        const next = new URLSearchParams(searchParams.toString());
        next.delete(NOTES_SESSION_QUERY_PARAM);
        const q = next.toString();
        router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
      }
    },
    [pathname, router, searchParams, sessionId]
  );

  const handleStartOver = () => {
    chatAbortRef.current?.abort();
    setPhase('compose');
    setSessionId(null);
    setNotes([{ id: nanoid(), title: '', body: '' }]);
    setSessionFiles([]);
    setUnderstanding(null);
    setPostBrief(EMPTY_POST_BRIEF);
    setChatMessages([]);
    setGenerateUiPhase('form');
    setNoteDraft('');
    setAnalysisSteps(createInitialNotesAnalysisSteps());
    const next = new URLSearchParams(searchParams.toString());
    next.delete(NOTES_SESSION_QUERY_PARAM);
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  const handleGenerate = () => {
    if (!understanding || !instruction.trim()) return;
    if (!workspaceId || !sessionId) {
      emitToast('Select a workspace before generating a post.', 'warning');
      return;
    }
    setPipelineKey((k) => k + 1);
    setGenerateUiPhase('pipeline');
  };

  if (phase === 'compose') {
    return (
      <NotesInputPhase
        notes={notes}
        analyzing={false}
        onNotesChange={setNotes}
        onAnalyze={() => void handleAnalyze()}
        latestSessionSlot={
          <RepurposeLatestSessionCard
            workspaceId={workspaceId}
            sourceType="notes"
            currentSessionId={sessionId}
            onOpenSession={openActiveSession}
            onSessionDeleted={handleSessionDeleted}
          />
        }
      />
    );
  }

  if (phase === 'analyzing') {
    return (
      <NotesAnalysisProgress
        steps={analysisSteps}
        noteCount={noteCount}
        progressLabel={analysisLabel}
      />
    );
  }

  if (phase === 'intelligence' && understanding) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          maxWidth: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'visible',
        }}
      >
        <NotesIntelligencePhase
          understanding={understanding}
          noteCount={noteCount}
          failedNotes={failedSessionNotes}
          brief={postBrief}
          noteDraft={noteDraft}
          onNoteDraftChange={setNoteDraft}
          onAddToBrief={handleAddToBrief}
          onAddNoteToBrief={handleAddNoteToBrief}
          onRemoveBriefItem={(id) => setPostBrief((prev) => removeBriefItem(prev, id))}
          onClearBriefDirection={() => setPostBrief((prev) => clearBriefDirection(prev))}
          onContinueToGenerate={handleContinueToGenerate}
          onStartOver={handleStartOver}
          chatMessages={chatMessages}
          chatLoading={chatLoading}
          onChatSend={(text, opts) => void handleChatSend(text, opts)}
          onAddChatToBrief={(text, label) => handleAddToBrief('chat', text, label)}
          fullscreen
        />
      </Box>
    );
  }

  if (phase === 'generate' && understanding && sessionId && workspaceId) {
    if (generateUiPhase === 'pipeline') {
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
          <DocumentsAgentPipelineView
            key={pipelineKey}
            workspaceId={workspaceId}
            sessionId={sessionId}
            instruction={instruction}
            intent={intent}
            settings={generateSettings}
            brief={postBrief}
            onBack={() => setGenerateUiPhase('form')}
            fullscreen
          />
        </Box>
      );
    }

    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          maxWidth: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'visible',
        }}
      >
        <NotesGenerateStep
          brief={postBrief}
          instruction={instruction}
          intent={intent}
          settings={generateSettings}
          onBack={() => setPhase('intelligence')}
          onInstructionChange={setInstruction}
          onIntentChange={setIntent}
          onSettingsChange={setGenerateSettings}
          onGenerate={handleGenerate}
          fullscreen
        />
      </Box>
    );
  }

  return null;
}
