'use client';

import * as React from 'react';
import { Box, Button } from '@mui/material';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { emitToast } from '@/utils/toastEvents';
import { APIService } from '@/services/api';
import {
  createContentRepurposeSession,
  getContentRepurposeSession,
  startContentRepurposeAnalysis,
  updateContentRepurposeBrief,
  uploadContentRepurposeFile,
} from '@/services/contentRepurposeApi';
import type { ContentRepurposeSessionDTO } from '@/services/contentRepurposeTypes';
import {
  consumeContentRepurposeAnalyzeStream,
  consumeContentRepurposeChatStream,
} from '@/services/contentRepurposeStream';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from '@/components/contentCreation/postGenerationRoutes';
import type {
  AnalysisStepState,
  DocumentChatMessage,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  DocumentUploadItem,
  DocumentsPhase,
  PostBrief,
  PostBriefItemKind,
} from './documentsTypes';
import { EMPTY_POST_BRIEF } from './documentsTypes';
import { ANALYSIS_STEPS, DOCUMENTS_SESSION_QUERY_PARAM } from './documentsConstants';

export type SessionFileInfo = {
  filename: string;
  parseStatus: string;
  parseError: string | null;
};
import {
  addToPostBrief,
  composeInstructionFromBrief,
  removeBriefItem,
  clearBriefDirection,
  suggestIntentFromBrief,
} from './postBriefHelpers';
import { DocumentsUploadPhase } from './DocumentsUploadPhase';
import { DocumentsAnalysisProgress } from './DocumentsAnalysisProgress';
import { DocumentsIntelligencePhase } from './DocumentsIntelligencePhase';
import { normalizeDocumentUnderstanding } from '../shared/understandingPoints';
import { DocumentsGenerateStep } from './DocumentsGenerateStep';
import { DocumentsAgentPipelineView } from './DocumentsAgentPipelineView';
import { RepurposeLatestSessionCard } from '../shared/RepurposeLatestSessionCard';
import { openRepurposeSession } from '../shared/repurposeOpenSession';
import { syncDocumentStepsFromBackendStep } from '../shared/repurposeStepSync';

const DEFAULT_GENERATE_SETTINGS: DocumentGenerateSettings = {
  tone: 'professional',
  length: 'medium',
  audienceTags: [],
};

const ORIENTATION_DISMISS_KEY = 'naplinc-documents-orientation-dismissed';

type DocumentsGenerateUiPhase = 'form' | 'pipeline';

function createInitialAnalysisSteps(): AnalysisStepState[] {
  return ANALYSIS_STEPS.map((s) => ({ ...s, status: 'pending' as const }));
}

export function DocumentsRepurposeView() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setHideChrome } = useLayoutChrome();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;

  const [phase, setPhase] = React.useState<DocumentsPhase>('upload');
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [files, setFiles] = React.useState<DocumentUploadItem[]>([]);
  const [saveToWorkspace, setSaveToWorkspace] = React.useState(true);
  const [analysisSteps, setAnalysisSteps] = React.useState<AnalysisStepState[]>(
    createInitialAnalysisSteps
  );
  const [analysisFileDetail, setAnalysisFileDetail] = React.useState<string | null>(null);
  const [understanding, setUnderstanding] = React.useState<DocumentUnderstanding | null>(null);
  const [showOrientation, setShowOrientation] = React.useState(true);
  const [postBrief, setPostBrief] = React.useState<PostBrief>(EMPTY_POST_BRIEF);
  const [noteDraft, setNoteDraft] = React.useState('');
  const [chatMessages, setChatMessages] = React.useState<DocumentChatMessage[]>([]);
  const [chatLoading, setChatLoading] = React.useState(false);
  const [instruction, setInstruction] = React.useState('');
  const [intent, setIntent] = React.useState('Thought leadership');
  const [generateSettings, setGenerateSettings] =
    React.useState<DocumentGenerateSettings>(DEFAULT_GENERATE_SETTINGS);
  const [generateUiPhase, setGenerateUiPhase] = React.useState<DocumentsGenerateUiPhase>('form');
  const [pipelineKey, setPipelineKey] = React.useState(0);
  const [sessionFiles, setSessionFiles] = React.useState<SessionFileInfo[]>([]);
  const chatAbortRef = React.useRef<AbortController | null>(null);
  const phaseRef = React.useRef(phase);
  phaseRef.current = phase;

  const attachAnalyzeStreamRef = React.useRef<(sid: string) => void>(() => {});

  const handleAnalyzeStreamEvent = React.useCallback(
    (evt: import('@/services/contentRepurposeTypes').ContentRepurposeAnalyzeEvent) => {
      if (evt.type === 'heartbeat' && evt.step === 'processing') {
        setAnalysisFileDetail('Parsing documents (first run may take several minutes)…');
        return;
      }
      if (evt.type === 'step') {
        const detail = evt.detail;
        if (
          evt.step === 'themes' &&
          evt.status === 'started' &&
          detail &&
          typeof detail.fileIndex === 'number' &&
          typeof detail.fileCount === 'number' &&
          typeof detail.filename === 'string'
        ) {
          setAnalysisFileDetail(
            `Analyzing file ${detail.fileIndex} of ${detail.fileCount}: ${detail.filename}`
          );
        }
        if (evt.step === 'processing' && evt.status === 'started') {
          setAnalysisFileDetail('Parsing documents…');
        }
        setAnalysisSteps((prev) =>
          prev.map((s) => {
            if (s.id !== evt.step) return s;
            if (evt.status === 'started') return { ...s, status: 'active' };
            if (evt.status === 'completed') return { ...s, status: 'complete' };
            return { ...s, status: 'pending' };
          })
        );
      }
    },
    []
  );

  const runAnalyzeStream = React.useCallback(
    async (sid: string): Promise<DocumentUnderstanding | null> => {
      if (!workspaceId) return null;
      let resolvedUnderstanding: DocumentUnderstanding | null = null;
      let streamError: Error | null = null;

      await consumeContentRepurposeAnalyzeStream(
        workspaceId,
        sid,
        (evt) => {
          handleAnalyzeStreamEvent(evt);
          if (evt.type === 'done') resolvedUnderstanding = evt.understanding;
          if (evt.type === 'error') streamError = new Error(evt.message);
        }
      );

      if (streamError) throw streamError;
      return resolvedUnderstanding;
    },
    [handleAnalyzeStreamEvent, workspaceId]
  );

  const documentCount = sessionFiles.length > 0 ? sessionFiles.length : files.length;
  const failedSessionFiles = sessionFiles.filter((f) => f.parseStatus === 'failed');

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
          emitToast('Documents analyzed. Add insights to your post brief when ready.', 'success');
        } catch (e: unknown) {
          if (phaseRef.current === 'analyzing') {
            emitToast(APIService.getErrorMessage(e), 'error');
            setPhase('upload');
            setSessionId(null);
          }
        }
      })();
    },
    [applySessionDto, runAnalyzeStream, workspaceId]
  );

  attachAnalyzeStreamRef.current = attachAnalyzeStream;

  const openActiveSession = React.useCallback(
    (id: string) => {
      void openRepurposeSession({
        workspaceId,
        sessionId: id,
        pathname,
        searchParams,
        router,
        sessionQueryParam: DOCUMENTS_SESSION_QUERY_PARAM,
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
          setAnalysisSteps(
            syncDocumentStepsFromBackendStep(createInitialAnalysisSteps(), dto.analysisStep)
          );
          setAnalysisFileDetail('Resuming analysis…');
          attachAnalyzeStreamRef.current(sid);
        },
        onFailed: (dto) => {
          emitToast(dto.analysisError || 'Document analysis failed.', 'error');
          setPhase('upload');
          setSessionId(null);
        },
      });
    },
    [applySessionDto, pathname, router, searchParams, workspaceId]
  );

  const immersiveActive = phase === 'intelligence' || phase === 'generate';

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

  React.useEffect(() => {
    try {
      if (sessionStorage.getItem(ORIENTATION_DISMISS_KEY) === '1') {
        setShowOrientation(false);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const resumeSessionId = searchParams.get(DOCUMENTS_SESSION_QUERY_PARAM);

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
          setAnalysisSteps(syncDocumentStepsFromBackendStep(createInitialAnalysisSteps(), dto.analysisStep));
          setAnalysisFileDetail('Resuming analysis…');
          attachAnalyzeStream(resumeSessionId);
          return;
        }

        if (dto.status === 'FAILED') {
          emitToast(dto.analysisError || 'Document analysis failed.', 'error');
          setPhase('upload');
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
        /* non-blocking sync */
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [postBrief, workspaceId, sessionId, phase]);

  const handleDismissOrientation = () => {
    setShowOrientation(false);
    try {
      sessionStorage.setItem(ORIENTATION_DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const handleAddToBrief = React.useCallback(
    (kind: PostBriefItemKind, text: string, sourceLabel: string) => {
      setPostBrief((prev) => {
        const { brief, added } = addToPostBrief(prev, kind, text, sourceLabel);
        if (added) {
          emitToast('Added to post brief', 'success');
        } else {
          emitToast('Already in your post brief', 'info');
        }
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
    if (!files.length || !workspaceId) {
      if (!workspaceId) emitToast('Select a workspace before analyzing documents.', 'warning');
      return;
    }

    setAnalysisFileDetail(null);
    setUnderstanding(null);
    setPostBrief(EMPTY_POST_BRIEF);
    setChatMessages([]);
    setGenerateUiPhase('form');
    setNoteDraft('');

    try {
      const { session } = await createContentRepurposeSession(workspaceId, saveToWorkspace);

      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set(DOCUMENTS_SESSION_QUERY_PARAM, session.id);
      router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });

      setSessionId(session.id);
      setPhase('analyzing');
      setAnalysisSteps(createInitialAnalysisSteps());

      for (const item of files) {
        await uploadContentRepurposeFile(workspaceId, session.id, item.file);
      }

      await startContentRepurposeAnalysis(workspaceId, session.id);
      attachAnalyzeStream(session.id);
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
      setPhase('upload');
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
    const composed = composeInstructionFromBrief(postBrief);
    setInstruction(composed);
    setIntent(suggestIntentFromBrief(postBrief));
    setGenerateUiPhase('form');
    setPhase('generate');
    if (workspaceId && sessionId) {
      void updateContentRepurposeBrief(workspaceId, sessionId, postBrief);
    }
  };

  const handleBackToIntelligence = () => {
    setGenerateUiPhase('form');
    setPhase('intelligence');
  };

  const handleBackFromPipeline = () => {
    setGenerateUiPhase('form');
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

  const handleSessionDeleted = React.useCallback(
    (deletedId: string) => {
      const urlSession = searchParams.get(DOCUMENTS_SESSION_QUERY_PARAM);
      if (sessionId === deletedId) {
        setSessionId(null);
      }
      if (urlSession === deletedId) {
        const next = new URLSearchParams(searchParams.toString());
        next.delete(DOCUMENTS_SESSION_QUERY_PARAM);
        const q = next.toString();
        router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
      }
    },
    [pathname, router, searchParams, sessionId]
  );

  const handleStartOver = () => {
    chatAbortRef.current?.abort();
    setPhase('upload');
    setSessionId(null);
    setSessionFiles([]);
    setFiles([]);
    setUnderstanding(null);
    setPostBrief(EMPTY_POST_BRIEF);
    setChatMessages([]);
    setGenerateUiPhase('form');
    setNoteDraft('');
    setAnalysisSteps(createInitialAnalysisSteps());
    const next = new URLSearchParams(searchParams.toString());
    next.delete(DOCUMENTS_SESSION_QUERY_PARAM);
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  if (phase === 'upload') {
    return (
      <DocumentsUploadPhase
        files={files}
        saveToWorkspace={saveToWorkspace}
        analyzing={false}
        onFilesChange={setFiles}
        onSaveToWorkspaceChange={setSaveToWorkspace}
        onAnalyze={handleAnalyze}
        latestSessionSlot={
          <RepurposeLatestSessionCard
            workspaceId={workspaceId}
            sourceType="documents"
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
      <Box>
        <DocumentsAnalysisProgress
          steps={analysisSteps}
          fileCount={documentCount}
          fileProgressLabel={analysisFileDetail}
        />
        <Box sx={{ mt: 2 }}>
          <Button size="small" disabled>
            Analyzing…
          </Button>
        </Box>
      </Box>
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
        <DocumentsIntelligencePhase
          understanding={understanding}
          fileCount={documentCount}
          failedFiles={failedSessionFiles}
          showOrientation={showOrientation}
          onDismissOrientation={handleDismissOrientation}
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
          onChatSend={handleChatSend}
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
            onBack={handleBackFromPipeline}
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
        <DocumentsGenerateStep
          brief={postBrief}
          instruction={instruction}
          intent={intent}
          settings={generateSettings}
          onBack={handleBackToIntelligence}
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
