'use client';

import { emitToast } from '@/utils/toastEvents';
import { CopyIcon, NotebookPenIcon, RefreshCwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type ConversationCompleteViewProps = {
  draft: string;
  onStartOver: () => void;
  onOpenEditor?: () => void;
};

export function ConversationCompleteView({
  draft,
  onStartOver,
  onOpenEditor,
}: ConversationCompleteViewProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      emitToast('Draft copied to clipboard.', 'success');
    } catch {
      emitToast('Could not copy draft.', 'error');
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-auto">
      <div className="border bg-card text-card-foreground w-full max-w-180 p-5 sm:p-6 rounded-xl">
        <h5 className="text-xl tracking-tight font-medium mb-1">Your draft is ready</h5>
        <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
          Review below, then open in the editor for quality scoring and polish.
        </p>

        <div className="border text-card-foreground p-4 mb-5 rounded-xl bg-background/50 max-h-80 overflow-auto">
          <pre className="m-0 whitespace-pre-wrap text-sm leading-relaxed">{draft}</pre>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
          {onOpenEditor ? (
            <Button onClick={onOpenEditor}>
              <NotebookPenIcon data-icon="inline-start" />
              Open in editor
            </Button>
          ) : null}
          <Button variant="outline" onClick={handleCopy}>
            <CopyIcon data-icon="inline-start" />
            Copy draft
          </Button>
          <Button variant="ghost" onClick={onStartOver}>
            <RefreshCwIcon data-icon="inline-start" />
            Start new chat
          </Button>
        </div>

        {!onOpenEditor ? (
          <span className="text-xs text-muted-foreground block mt-4">
            Editor handoff will connect when the conversation API is live.
          </span>
        ) : null}
      </div>
    </div>
  );
}
