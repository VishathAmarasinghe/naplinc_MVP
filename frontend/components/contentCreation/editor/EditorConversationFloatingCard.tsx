'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { ConversationChatArea } from '@/components/contentCreation/conversation/ConversationChatArea';
import { ConversationInputBar } from '@/components/contentCreation/conversation/ConversationInputBar';
import { useEditorIdeationChat } from './useEditorIdeationChat';
import { ChevronDownIcon, MessageSquareIcon, WandSparklesIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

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
    <div className="px-4 pt-2 pb-1 border-b">
      <Button variant="ghost" size="sm" className="mb-1" onClick={() => setExpanded((e) => !e)}>
        Detected context · {Math.round(readinessScore * 100)}% ready{' '}
        <ChevronDownIcon
          data-icon="inline-end"
          className={cn('transition-transform', expanded && 'rotate-180')}
        />
      </Button>
      {expanded ? (
        <div>
          <div className="flex flex-col gap-1.5 pb-2">
            {context.topic ? (
              <span className="text-xs text-muted-foreground">
                <strong>Topic:</strong> {context.topic}
              </span>
            ) : null}
            {context.audience ? (
              <span className="text-xs text-muted-foreground">
                <strong>Audience:</strong> {context.audience}
              </span>
            ) : null}
            {context.mainInsight ? (
              <span className="text-xs text-muted-foreground">
                <strong>Insight:</strong> {context.mainInsight}
              </span>
            ) : null}
            {context.tone ? (
              <span className="text-xs text-muted-foreground">
                <strong>Tone:</strong> {context.tone}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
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
  const isMobile = useIsMobile();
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
    [cardSize.height, cardSize.width, isMobile],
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
    [persistSize],
  );

  const handleSend = React.useCallback(
    (text: string) => {
      void sendMessage(text);
      setInputKey((k) => k + 1);
    },
    [sendMessage],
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
    <div
      className={cn(
        'pointer-events-auto fixed z-20 flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-lg duration-200 animate-in fade-in-0',
        isMobile && 'inset-x-3 bottom-3 h-[min(70vh,560px)]',
      )}
      style={
        isMobile
          ? undefined
          : {
              right: VIEWPORT_MARGIN,
              bottom: VIEWPORT_MARGIN,
              width: clamped.width,
              height: clamped.height,
            }
      }
      role="dialog"
      aria-labelledby="editor-conversation-title"
      aria-modal={false}
    >
      {!isMobile ? (
        <div
          className="absolute top-0 left-0 w-5 h-5 z-2 before:content-[''] before:absolute before:top-1 before:left-1 before:w-2.5 before:h-2.5 before:border-t-2 before:border-l-2 before:rounded-sm cursor-nwse-resize touch-none"
          role="separator"
          aria-label="Resize conversation panel"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
        />
      ) : null}

      <div className="flex gap-2 items-center shrink-0 px-4 py-2.5 border-b bg-primary/4">
        <MessageSquareIcon className="size-4 text-primary" />
        <div className="flex-1 min-w-0">
          <h6 className="text-sm truncate font-semibold" id="editor-conversation-title">
            Ideation Chat
          </h6>
          <span className="text-xs truncate text-muted-foreground">
            {messageCount > 0 ? `${messageCount} messages` : 'Conversation'}
          </span>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close conversation">
          <XIcon />
        </Button>
      </div>

      {isLoading ? <Progress value={null} className="shrink-0" /> : null}

      {state ? (
        <CompactContextSummary
          context={state.extractedContext}
          readinessScore={state.readinessScore}
        />
      ) : null}

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {state ? (
          <ConversationChatArea
            messages={state.messages}
            isAssistantTyping={state.isAssistantTyping || isLoading}
            onSendSuggestion={handleSend}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <p className="text-sm text-muted-foreground">
              {isLoading ? 'Loading conversation…' : 'No conversation loaded.'}
            </p>
          </div>
        )}
      </div>

      {conversationDirty ? (
        <div className="shrink-0 px-4 py-2 border-t bg-warning/8 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">Conversation updated</span>
          <Button size="sm" disabled={busy} onClick={() => void handleRegenerate()}>
            <WandSparklesIcon data-icon="inline-start" />
            {isRegenerating ? 'Regenerating…' : 'Regenerate post'}
          </Button>
        </div>
      ) : null}

      <ConversationInputBar compact disabled={busy || !state} onSend={handleSend} key={inputKey} />
    </div>
  );

  return createPortal(panel, document.body);
}
