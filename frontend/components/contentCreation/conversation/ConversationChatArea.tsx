'use client';

import * as React from 'react';
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from '@/components/ai/conversation';
import { Message, MessageContent, MessageResponse } from '@/components/ai/message';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { Suggestion, Suggestions } from '@/components/ai/suggestion';
import { CONVERSATION_STARTER_PROMPTS, IDEATION_CHAT_PRODUCT } from './conversationConstants';
import type { ConversationMessage } from './types';
import { cn } from '@/lib/utils';

export type ConversationChatAreaProps = {
  messages: ConversationMessage[];
  isAssistantTyping: boolean;
  isSessionLoading?: boolean;
  onSendSuggestion: (text: string) => void;
};

export function ConversationChatArea({
  messages,
  isAssistantTyping,
  isSessionLoading = false,
  onSendSuggestion,
}: ConversationChatAreaProps) {
  const hasStreamingMessage = messages.some((m) => m.isStreaming);
  const showThinkingLoader = isAssistantTyping && !hasStreamingMessage && !isSessionLoading;
  const isEmpty = messages.length === 0 && !showThinkingLoader && !isSessionLoading;

  return (
    <div className={cn('relative bg-background/40', 'flex min-h-0 flex-1 flex-col')}>
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-3 py-4 sm:px-4">
          {isSessionLoading && messages.length === 0 ? (
            <div className="flex min-h-[280px] flex-1 items-center justify-center">
              <Loader size={24} />
            </div>
          ) : isEmpty ? (
            <ConversationEmptyState
              className="min-h-[280px]"
              title="Start thinking out loud"
              description={IDEATION_CHAT_PRODUCT.description}
            >
              <div className="mt-4 w-full max-w-140">
                <span className="text-xs text-muted-foreground block mb-3 text-center">
                  Try one of these
                </span>
                <div className="flex flex-wrap justify-center gap-2">
                  {CONVERSATION_STARTER_PROMPTS.map((prompt) => (
                    <Suggestion
                      key={prompt}
                      suggestion={prompt}
                      onClick={onSendSuggestion}
                      className="max-w-full whitespace-normal text-left"
                    />
                  ))}
                </div>
              </div>
            </ConversationEmptyState>
          ) : (
            <>
              {messages.map((msg) => (
                <div className="w-full" key={msg.id}>
                  <Message from={msg.role === 'user' ? 'user' : 'assistant'}>
                    <MessageContent
                      className={
                        msg.role === 'assistant'
                          ? 'rounded-xl border border-border/60 bg-muted/40 px-4 py-3'
                          : undefined
                      }
                    >
                      {msg.role === 'assistant' ? (
                        <>
                          {msg.content ? (
                            <MessageResponse>{msg.content}</MessageResponse>
                          ) : msg.isStreaming ? (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <Loader size={16} />
                              <Shimmer className="text-sm">Thinking with you…</Shimmer>
                            </div>
                          ) : null}
                          {msg.isStreaming && msg.content ? (
                            <span
                              className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-primary align-middle"
                              aria-hidden
                            />
                          ) : null}
                        </>
                      ) : (
                        <p className="m-0 whitespace-pre-wrap text-foreground">{msg.content}</p>
                      )}
                    </MessageContent>
                  </Message>
                  {msg.role === 'assistant' &&
                  !msg.isStreaming &&
                  msg.followUpSuggestions?.length ? (
                    <div className="mt-2 pl-0 sm:pl-2">
                      <Suggestions className="pb-1">
                        {msg.followUpSuggestions.map((s) => (
                          <Suggestion key={s} suggestion={s} onClick={onSendSuggestion} size="sm" />
                        ))}
                      </Suggestions>
                    </div>
                  ) : null}
                </div>
              ))}
              {showThinkingLoader ? (
                <Message from="assistant">
                  <MessageContent className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader size={18} />
                      <Shimmer className="text-sm">Thinking with you…</Shimmer>
                    </div>
                  </MessageContent>
                </Message>
              ) : null}
            </>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
    </div>
  );
}
