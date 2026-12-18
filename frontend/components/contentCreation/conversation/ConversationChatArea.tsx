'use client';

import * as React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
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
import { useNaplincAiTokenScope } from './useNaplincAiTokenScope';
import type { ConversationMessage } from './types';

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
  const theme = useTheme();
  const tokenScope = useNaplincAiTokenScope('flex min-h-0 flex-1 flex-col');
  const hasStreamingMessage = messages.some((m) => m.isStreaming);
  const showThinkingLoader = isAssistantTyping && !hasStreamingMessage && !isSessionLoading;
  const isEmpty = messages.length === 0 && !showThinkingLoader && !isSessionLoading;

  return (
    <Box
      className={tokenScope}
      sx={{
        position: 'relative',
        bgcolor: alpha(theme.palette.background.default, 0.4),
      }}
    >
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-3 py-4 sm:px-4">
          {isSessionLoading && messages.length === 0 ? (
            <Box className="flex min-h-[280px] flex-1 items-center justify-center">
              <Loader size={24} />
            </Box>
          ) : isEmpty ? (
            <ConversationEmptyState
              className="min-h-[280px]"
              title="Start thinking out loud"
              description={IDEATION_CHAT_PRODUCT.description}
            >
              <Box sx={{ mt: 2, width: '100%', maxWidth: 560 }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mb: 1.5, textAlign: 'center' }}
                >
                  Try one of these
                </Typography>
                <Box className="flex flex-wrap justify-center gap-2">
                  {CONVERSATION_STARTER_PROMPTS.map((prompt) => (
                    <Suggestion
                      key={prompt}
                      suggestion={prompt}
                      onClick={onSendSuggestion}
                      className="max-w-full whitespace-normal text-left"
                    />
                  ))}
                </Box>
              </Box>
            </ConversationEmptyState>
          ) : (
            <>
              {messages.map((msg) => (
                <Box key={msg.id} className="w-full">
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
                    <Box className="mt-2 pl-0 sm:pl-2">
                      <Suggestions className="pb-1">
                        {msg.followUpSuggestions.map((s) => (
                          <Suggestion
                            key={s}
                            suggestion={s}
                            onClick={onSendSuggestion}
                            size="sm"
                          />
                        ))}
                      </Suggestions>
                    </Box>
                  ) : null}
                </Box>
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
    </Box>
  );
}
