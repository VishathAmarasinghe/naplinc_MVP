'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Collapse,
  Fade,
  IconButton,
  LinearProgress,
  Paper,
  Portal,
  Stack,
  Typography,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { ConversationChatArea } from '@/components/contentCreation/conversation/ConversationChatArea';
import { ConversationInputBar } from '@/components/contentCreation/conversation/ConversationInputBar';
import { useNaplincAiTokenScope } from '@/components/contentCreation/conversation/useNaplincAiTokenScope';
import { useEditorIdeationChat } from './useEditorIdeationChat';

const CARD_SIZE_STORAGE_KEY = 'naplinc-editor-conversation-card-size';
const DEFAULT_WIDTH = 420;
const DEFAULT_HEIGHT = 560;
const MIN_WIDTH = 300;
const MIN_HEIGHT = 360;
const VIEWPORT_MARGIN = 24;

export type EditorConversationFloatingCardProps = {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  sessionId: string;
  runId: string;
  onPostTextRegenerated: (postText: string) => void;
};

function readStoredSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  try {
    const raw = window.localStorage.getItem(CARD_SIZE_STORAGE_KEY);
    if (!raw) return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
    const parsed = JSON.parse(raw) as { width?: number; height?: number };
    if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
      return { width: parsed.width, height: parsed.height };
    }
  } catch {
    /* ignore */
  }
  return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
}

function clampSize(width: number, height: number) {
  const maxW = typeof window !== 'undefined' ? window.innerWidth - VIEWPORT_MARGIN * 2 : 900;
  const maxH = typeof window !== 'undefined' ? window.innerHeight - VIEWPORT_MARGIN * 2 : 800;
  return {
    width: Math.min(maxW, Math.max(MIN_WIDTH, width)),
    height: Math.min(maxH, Math.max(MIN_HEIGHT, height)),
  };
}

function CompactContextSummary({
  context,
  readinessScore,
}: {
  context: {
    topic: string | null;
    audience: string | null;
    mainInsight: string | null;
    tone: string | null;
  };
  readinessScore: number;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const hasAny =
    Boolean(context.topic?.trim()) ||
    Boolean(context.audience?.trim()) ||
    Boolean(context.mainInsight?.trim()) ||
    Boolean(context.tone?.trim());

  if (!hasAny) return null;

  return (
    <Box sx={{ px: 2, pt: 1, pb: 0.5, borderBottom: 1, borderColor: 'divider' }}>
      <Button
        size="small"
        onClick={() => setExpanded((e) => !e)}
        endIcon={
          <ExpandMoreRoundedIcon
            sx={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: '0.2s' }}
          />
        }
        sx={{ textTransform: 'none', color: 'text.secondary', mb: 0.5 }}
      >
        Detected context · {Math.round(readinessScore * 100)}% ready
      </Button>
      <Collapse in={expanded}>
        <Stack spacing={0.75} sx={{ pb: 1 }}>
          {context.topic ? (
            <Typography variant="caption" color="text.secondary">
              <strong>Topic:</strong> {context.topic}
            </Typography>
          ) : null}
          {context.audience ? (
            <Typography variant="caption" color="text.secondary">
              <strong>Audience:</strong> {context.audience}
            </Typography>
          ) : null}
          {context.mainInsight ? (
            <Typography variant="caption" color="text.secondary">
              <strong>Insight:</strong> {context.mainInsight}
            </Typography>
          ) : null}
          {context.tone ? (
            <Typography variant="caption" color="text.secondary">
              <strong>Tone:</strong> {context.tone}
            </Typography>
          ) : null}
        </Stack>
      </Collapse>
    </Box>
  );
}

export function EditorConversationFloatingCard({
  open,
  onClose,
  workspaceId,
  sessionId,
  runId,
  onPostTextRegenerated,
}: EditorConversationFloatingCardProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const tokenScope = useNaplincAiTokenScope();
  const [inputKey, setInputKey] = React.useState(0);
  const [mounted, setMounted] = React.useState(false);
  const [cardSize, setCardSize] = React.useState(readStoredSize);
  const resizeRef = React.useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  const { state, isLoading, isRegenerating, conversationDirty, sendMessage, regeneratePost } =
    useEditorIdeationChat({
      workspaceId,
      sessionId,
      runId,
      enabled: open,
    });

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setCardSize((s) => clampSize(s.width, s.height));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  const persistSize = React.useCallback((width: number, height: number) => {
    try {
      window.localStorage.setItem(CARD_SIZE_STORAGE_KEY, JSON.stringify({ width, height }));
    } catch {
      /* ignore */
    }
  }, []);

  const handleResizePointerDown = React.useCallback(
    (e: React.PointerEvent) => {
      if (isMobile) return;
      e.preventDefault();
      e.stopPropagation();
      resizeRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startW: cardSize.width,
        startH: cardSize.height,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [cardSize.height, cardSize.width, isMobile]
  );

  const handleResizePointerMove = React.useCallback((e: React.PointerEvent) => {
    const drag = resizeRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const deltaX = drag.startX - e.clientX;
    const deltaY = drag.startY - e.clientY;
    setCardSize(clampSize(drag.startW + deltaX, drag.startH + deltaY));
  }, []);

  const handleResizePointerUp = React.useCallback(
    (e: React.PointerEvent) => {
      const drag = resizeRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      resizeRef.current = null;
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      setCardSize((s) => {
        const next = clampSize(s.width, s.height);
        persistSize(next.width, next.height);
        return next;
      });
    },
    [persistSize]
  );

  const handleSend = React.useCallback(
    (text: string) => {
      void sendMessage(text);
      setInputKey((k) => k + 1);
    },
    [sendMessage]
  );

  const handleRegenerate = React.useCallback(async () => {
    const text = await regeneratePost();
    if (text) onPostTextRegenerated(text);
  }, [onPostTextRegenerated, regeneratePost]);

  const messageCount = state?.messages.length ?? 0;
  const busy = isLoading || isRegenerating || Boolean(state?.isAssistantTyping);
  const clamped = clampSize(cardSize.width, cardSize.height);

  if (!mounted || !open) return null;

  const panel = (
    <Fade in={open}>
      <Paper
        className={tokenScope}
        role="dialog"
        aria-labelledby="editor-conversation-title"
        aria-modal={false}
        elevation={12}
        sx={{
          position: 'fixed',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          pointerEvents: 'auto',
          zIndex: (t) => t.zIndex.modal,
          boxShadow: (t) => t.shadows[16],
          ...(isMobile
            ? {
                left: 12,
                right: 12,
                bottom: 12,
                top: 'auto',
                width: 'auto',
                maxHeight: 'min(70vh, 560px)',
                height: 'min(70vh, 560px)',
                borderRadius: 2,
              }
            : {
                right: VIEWPORT_MARGIN,
                bottom: VIEWPORT_MARGIN,
                width: clamped.width,
                height: clamped.height,
                borderRadius: 2,
              }),
        }}
      >
        {!isMobile ? (
          <Box
            role="separator"
            aria-label="Resize conversation panel"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onPointerCancel={handleResizePointerUp}
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: 20,
              height: 20,
              cursor: 'nwse-resize',
              zIndex: 2,
              touchAction: 'none',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 4,
                left: 4,
                width: 10,
                height: 10,
                borderTop: `2px solid ${theme.palette.divider}`,
                borderLeft: `2px solid ${theme.palette.divider}`,
                borderRadius: '2px 0 0 0',
              },
            }}
          />
        ) : null}

        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          sx={{
            flexShrink: 0,
            px: 2,
            py: 1.25,
            borderBottom: 1,
            borderColor: 'divider',
            bgcolor: (t) => alpha(t.palette.primary.main, 0.04),
          }}
        >
          <ChatBubbleOutlineRoundedIcon color="primary" fontSize="small" />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography id="editor-conversation-title" variant="subtitle2" fontWeight={700} noWrap>
              Ideation Chat
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {messageCount > 0 ? `${messageCount} messages` : 'Conversation'}
            </Typography>
          </Box>
          <IconButton size="small" onClick={onClose} aria-label="Close conversation">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>

        {isLoading ? <LinearProgress sx={{ flexShrink: 0 }} /> : null}

        {state ? (
          <CompactContextSummary
            context={state.extractedContext}
            readinessScore={state.readinessScore}
          />
        ) : null}

        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {state ? (
            <ConversationChatArea
              messages={state.messages}
              isAssistantTyping={state.isAssistantTyping || isLoading}
              onSendSuggestion={handleSend}
            />
          ) : (
            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
              <Typography variant="body2" color="text.secondary">
                {isLoading ? 'Loading conversation…' : 'No conversation loaded.'}
              </Typography>
            </Box>
          )}
        </Box>

        {conversationDirty ? (
          <Box
            sx={{
              flexShrink: 0,
              px: 2,
              py: 1,
              borderTop: 1,
              borderColor: 'divider',
              bgcolor: (t) => alpha(t.palette.warning.main, 0.08),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Conversation updated
            </Typography>
            <Button
              size="small"
              variant="contained"
              startIcon={<AutoFixHighRoundedIcon />}
              disabled={busy}
              onClick={() => void handleRegenerate()}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {isRegenerating ? 'Regenerating…' : 'Regenerate post'}
            </Button>
          </Box>
        ) : null}

        <ConversationInputBar compact disabled={busy || !state} onSend={handleSend} key={inputKey} />
      </Paper>
    </Fade>
  );

  return <Portal>{panel}</Portal>;
}
