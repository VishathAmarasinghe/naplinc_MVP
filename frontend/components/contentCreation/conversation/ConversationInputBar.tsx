'use client';

import * as React from 'react';
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from '@/components/ai/prompt-input';
import { cn } from '@/lib/utils';

export type ConversationInputBarProps = {
  disabled?: boolean;
  compact?: boolean;
  onSend: (text: string) => void;
};

export function ConversationInputBar({ disabled, compact, onSend }: ConversationInputBarProps) {
  const handleSubmit = React.useCallback(
    (message: PromptInputMessage) => {
      const text = message.text?.trim();
      if (!text || disabled) return;
      onSend(text);
    },
    [disabled, onSend],
  );

  return (
    <div
      className={cn(
        'border-t bg-card/95 backdrop-blur-sm',
        compact ? 'px-3' : 'px-4 sm:px-6',
        compact ? 'py-2.5' : 'py-4',
      )}
    >
      <div className={compact ? 'w-full' : 'mx-auto w-full max-w-3xl'}>
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              placeholder="Share a thought, story, or opinion…"
              disabled={disabled}
              className="min-h-[52px] max-h-[160px] resize-none"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <div className="flex-1" />
            <PromptInputSubmit disabled={disabled} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
