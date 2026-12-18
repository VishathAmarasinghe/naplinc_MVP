import {
  IDEATION_CHAT_RECENT_MESSAGE_WINDOW,
  IDEATION_CHAT_SUMMARIZE_BATCH_SIZE,
} from './ideationChat.constants';
import type { IdeationChatMessageDto } from './ideationChat.schema';

export type IdeationChatLlmConversationContext = {
  conversationSummary: string | null;
  recentMessages: IdeationChatMessageDto[];
};

/** Messages not yet folded into conversationSummary and outside the recent tail window. */
export function getMessagesPendingSummarization(
  messages: IdeationChatMessageDto[],
  summarizedMessageCount: number
): IdeationChatMessageDto[] {
  const recentStart = Math.max(0, messages.length - IDEATION_CHAT_RECENT_MESSAGE_WINDOW);
  if (recentStart <= summarizedMessageCount) return [];
  return messages.slice(summarizedMessageCount, recentStart);
}

export function shouldCompactConversation(
  messages: IdeationChatMessageDto[],
  summarizedMessageCount: number
): boolean {
  return (
    getMessagesPendingSummarization(messages, summarizedMessageCount).length >=
    IDEATION_CHAT_SUMMARIZE_BATCH_SIZE
  );
}

export function buildLlmConversationContext(
  messages: IdeationChatMessageDto[],
  conversationSummary: string | null
): IdeationChatLlmConversationContext {
  return {
    conversationSummary: conversationSummary?.trim() || null,
    recentMessages: messages.slice(-IDEATION_CHAT_RECENT_MESSAGE_WINDOW),
  };
}
