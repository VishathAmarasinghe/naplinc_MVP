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
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from '@/components/ai/prompt-input';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { useStickToBottomContext } from 'use-stick-to-bottom';
import type { DocumentChatMessage } from './documentsTypes';
import { DOCUMENTS_CHAT_PROMPTS } from './documentsConstants';
import { WEB_CONTENT_CHAT_PROMPTS } from '../webContent/webContentConstants';
import { NOTES_CHAT_PROMPTS } from '../notes/notesConstants';
import type { RepurposeIntelligenceSource } from '../shared/RepurposeIntelligenceHero';
import { isTextInBrief } from './postBriefHelpers';
import type { PostBrief } from './documentsTypes';
import { AddToBriefIconButton } from './AddToBriefIconButton';
import { Source, Sources, SourcesContent, SourcesTrigger } from '@/components/ai/sources';
import { cn } from '@/lib/utils';

export type DocumentsChatSendOptions = {
  addUserMessageToBrief?: boolean;
};

export type DocumentsChatPanelProps = {
  messages: DocumentChatMessage[];
  isAssistantTyping: boolean;
  brief: PostBrief;
  onSend: (text: string, options?: DocumentsChatSendOptions) => void;
  onAddToBrief: (text: string, sourceLabel: string) => void;
  /** Taller panel for fullscreen intelligence layout. */
  fillHeight?: boolean;
  sourceType?: RepurposeIntelligenceSource;
};

const CHAT_COPY: Record<
  RepurposeIntelligenceSource,
  {
    title: string;
    caption: string;
    emptyTitle: string;
    emptyDescription: string;
    thinking: string;
    prompts: string[];
    placeholder: string;
  }
> = {
  documents: {
    title: 'AI Content Strategist',
    caption:
      'Answers use only your uploaded documents. Use the icon on a reply to add it to your post brief.',
    emptyTitle: 'Explore your documents',
    emptyDescription: 'Ask about insights, hooks, or post ideas.',
    thinking: 'Reviewing your documents…',
    prompts: DOCUMENTS_CHAT_PROMPTS,
    placeholder: 'Ask about insights, angles, or hooks…',
  },
  web: {
    title: 'AI Content Strategist',
    caption:
      'Answers use only your analyzed pages. Use the icon on a reply to add it to your post brief.',
    emptyTitle: 'Explore your web content',
    emptyDescription: 'Ask about insights, hooks, or post ideas from your pages.',
    thinking: 'Reviewing your pages…',
    prompts: WEB_CONTENT_CHAT_PROMPTS,
    placeholder: 'Ask about insights, hooks, or ideas from your pages…',
  },
  notes: {
    title: 'AI Content Strategist',
    caption:
      'Answers use only your analyzed notes. Use the icon on a reply to add it to your post brief.',
    emptyTitle: 'Explore your notes',
    emptyDescription: 'Ask about insights, hooks, or post ideas from your notes.',
    thinking: 'Reviewing your notes…',
    prompts: NOTES_CHAT_PROMPTS,
    placeholder: 'Ask about insights, hooks, or ideas from your notes…',
  },
};

function AutoScrollMessages({ messageCount, typing }: { messageCount: number; typing: boolean }) {
  const { scrollToBottom } = useStickToBottomContext();

  React.useEffect(() => {
    scrollToBottom();
  }, [messageCount, typing, scrollToBottom]);

  return null;
}

export function DocumentsChatPanel({
  messages,
  isAssistantTyping,
  brief,
  onSend,
  onAddToBrief,
  fillHeight = false,
  sourceType = 'documents',
}: DocumentsChatPanelProps) {
  const chatCopy = CHAT_COPY[sourceType];
  const [includeInBrief, setIncludeInBrief] = React.useState(false);
  const showThinking = isAssistantTyping && !messages.some((m) => m.isStreaming);
  const isEmpty = messages.length === 0 && !showThinking;

  const handleSubmit = React.useCallback(
    (message: PromptInputMessage) => {
      const text = message.text?.trim();
      if (!text || isAssistantTyping) return;
      onSend(text, { addUserMessageToBrief: includeInBrief });
      if (includeInBrief) setIncludeInBrief(false);
    },
    [isAssistantTyping, onSend, includeInBrief],
  );

  return (
    <div
      className={cn(
        'border bg-card text-card-foreground rounded-xl overflow-hidden flex flex-col',
        fillHeight
          ? 'min-h-105 sm:min-h-120 lg:min-h-140 h-105 sm:h-120 lg:h-140 max-h-none'
          : 'min-h-95 md:h-[calc(100vh_-_420px)] max-h-140',
        'flex min-h-0 flex-col',
      )}
    >
      <div className="px-4 py-3 border-b shrink-0">
        <h6 className="text-sm font-medium">{chatCopy.title}</h6>
        <span className="text-xs text-muted-foreground">{chatCopy.caption}</span>
      </div>

      <Conversation className="min-h-0 flex-1">
        <AutoScrollMessages messageCount={messages.length} typing={showThinking} />
        <ConversationContent className="mx-auto w-full gap-4 px-3 py-3">
          {isEmpty ? (
            <ConversationEmptyState
              className="min-h-[160px]"
              title={chatCopy.emptyTitle}
              description={chatCopy.emptyDescription}
            >
              <div className="mt-4 w-full">
                <span className="text-xs text-muted-foreground block mb-2 text-center">
                  Suggested prompts
                </span>
                <Suggestions>
                  {chatCopy.prompts.map((prompt) => (
                    <Suggestion key={prompt} suggestion={prompt} onClick={(p) => onSend(p)} />
                  ))}
                </Suggestions>
              </div>
            </ConversationEmptyState>
          ) : (
            <>
              {messages.map((msg) => {
                const showBriefAction =
                  msg.role === 'assistant' && Boolean(msg.content) && !msg.isStreaming;
                const inBrief = showBriefAction ? isTextInBrief(brief, msg.content) : false;

                return (
                  <div className="w-full max-w-full" key={msg.id}>
                    <Message from={msg.role === 'user' ? 'user' : 'assistant'}>
                      <MessageContent
                        className={
                          msg.role === 'assistant'
                            ? 'relative rounded-xl border border-border/60 bg-muted/40 px-4 py-3 pr-10'
                            : undefined
                        }
                      >
                        {msg.role === 'assistant' ? (
                          msg.content ? (
                            <>
                              {msg.sources && msg.sources.length > 0 ? (
                                <Sources className="mb-3">
                                  <SourcesTrigger count={msg.sources.length} />
                                  <SourcesContent>
                                    {msg.sources.map((source) => (
                                      <Source
                                        key={source.fileId || source.title}
                                        href="#"
                                        title={source.title}
                                        onClick={(e) => e.preventDefault()}
                                      />
                                    ))}
                                  </SourcesContent>
                                </Sources>
                              ) : null}
                              <MessageResponse>{msg.content}</MessageResponse>
                              {showBriefAction ? (
                                <div className="absolute top-1.5 right-1.5 z-1">
                                  <AddToBriefIconButton
                                    inBrief={inBrief}
                                    onClick={() => onAddToBrief(msg.content, 'From chat')}
                                  />
                                </div>
                              ) : null}
                            </>
                          ) : (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <Loader size={16} />
                              <Shimmer className="text-sm">{chatCopy.thinking}</Shimmer>
                            </div>
                          )
                        ) : (
                          <span className="whitespace-pre-wrap">{msg.content}</span>
                        )}
                      </MessageContent>
                    </Message>
                  </div>
                );
              })}
              {showThinking ? (
                <Message from="assistant">
                  <MessageContent className="rounded-xl border border-border/60 bg-muted/40 px-4 py-3">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader size={16} />
                      <Shimmer className="text-sm">{chatCopy.thinking}</Shimmer>
                    </div>
                  </MessageContent>
                </Message>
              ) : null}
            </>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t bg-card/95 px-4 py-3 shrink-0">
        <Field orientation="horizontal" className="mb-2" data-disabled={isAssistantTyping}>
          <Checkbox
            id="include-in-brief"
            checked={includeInBrief}
            onCheckedChange={setIncludeInBrief}
            disabled={isAssistantTyping}
          />
          <FieldLabel
            htmlFor="include-in-brief"
            className="text-xs font-normal text-muted-foreground"
          >
            Include my message in post brief
          </FieldLabel>
        </Field>
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              placeholder={chatCopy.placeholder}
              disabled={isAssistantTyping}
              className="min-h-[48px] max-h-[120px]"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <div className="flex-1" />
            <PromptInputSubmit disabled={isAssistantTyping} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
