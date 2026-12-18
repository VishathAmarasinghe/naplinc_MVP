import {
  LINKEDIN_SPECIALIST_ROLE,
  LINKEDIN_WRITING_GUIDELINES,
} from '../postGeneration/postGeneration.linkedinGuidelines';
import type { IdeationChatLlmConversationContext } from './ideationChat.memory';
import type { IdeationChatMessageDto } from './ideationChat.schema';

export const IDEATION_CHAT_CONVERSATION_RULES = `
Ideation Chat rules (conversational brainstorming — NOT a guided interview):
- The user leads; you collaborate. Respond naturally like a thoughtful peer, not a form or onboarding wizard.
- Ask at most ONE follow-up question per turn when it genuinely deepens the idea; never interrogate with a list.
- Help explore angles, stories, hooks, audience, and takeaways — do not draft the full LinkedIn post yet unless asked.
- Keep replies concise (2–5 short paragraphs max). No generic motivational fluff or corporate jargon.
- When you sense enough material for a strong post, you may gently suggest generating — do not pressure early.
- Never invent facts, employers, metrics, or stories the user did not share.
`.trim();

export const IDEATION_CHAT_REPLY_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

${IDEATION_CHAT_CONVERSATION_RULES}

Output a natural reply and 3–4 short follow-up chips the user could tap next (distinct, specific to this turn).`;

/** Plain-text reply for streaming (suggestions come from turn-state pass). */
export const IDEATION_CHAT_REPLY_STREAM_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

${IDEATION_CHAT_CONVERSATION_RULES}

Write only your conversational reply as plain text (no JSON, no bullet list of chips).`;

export const IDEATION_CHAT_CONTEXT_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

Extract structured understanding from the full conversation. Use only what the user actually said; leave fields null when unknown.`;

export const IDEATION_CHAT_READINESS_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

Judge whether there is enough substance to write a strong LinkedIn post from this conversation.
- readinessScore: 0.0–1.0 (0.62+ with at least 2 substantive user messages usually means ready).
- generationReady: true only when topic, insight, and audience or story beats are reasonably clear.
- reason: one sentence explaining the score.`;

export const IDEATION_CHAT_TURN_STATE_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

In one pass, extract structured understanding AND judge generation readiness from the conversation.
- Use only what the user actually said; leave string fields null when unknown.
- hookIdeas: up to 5 short hook angles from the chat.
- readinessScore: 0.0–1.0 (0.62+ with at least 2 substantive user messages usually means ready).
- generationReady: true only when topic, insight, and audience or story beats are reasonably clear.
- reason: one sentence explaining readiness.
- followUpSuggestions: 3–4 short chips the user could tap next (distinct, specific to this turn).`;

export const IDEATION_CHAT_DEVELOPED_SUMMARY_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

Produce "Here's what we've developed together" before drafting.
- overview: 2–4 sentences naming the post angle and reader payoff.
- points: 4–7 bullets with specific themes from the chat (not generic filler).`;

export const IDEATION_CHAT_DRAFT_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

Write ONE polished LinkedIn post as plain text (no markdown headings).
- Short paragraphs and line breaks for mobile skimming.
- Strong hook in the first line; deliver on it by the end.
- Do not exceed 3000 characters.
- No invented statistics or employers.
Output JSON: post_text, hook_line, optional cta_line.`;

export const IDEATION_CHAT_CONVERSATION_SUMMARY_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

You maintain a rolling memory of an Ideation Chat session so the assistant can continue without losing context.

Merge the prior summary (if any) with the new transcript batch into ONE updated summary.

Preserve with high fidelity:
- Topic, audience, tone, and main insight the user stated
- Story beats, examples, metrics, and quotes the user gave (no invention)
- Hook angles and post direction they explored
- Open questions or tensions still unresolved
- Explicit preferences (length, style, what to avoid)

Omit filler, repeated pleasantries, and redundant back-and-forth.
Do not add facts the user never mentioned.
Output JSON only: { "summary": "..." } (plain prose, 150–800 words).`;

export function formatMessagesForLlm(messages: IdeationChatMessageDto[]): string {
  return messages
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.trim()}`)
    .join('\n\n');
}

function formatConversationBlock(ctx: IdeationChatLlmConversationContext): string {
  const parts: string[] = [];
  if (ctx.conversationSummary) {
    parts.push(`Earlier conversation (summarized):\n${ctx.conversationSummary.trim()}`);
  }
  if (ctx.recentMessages.length) {
    parts.push(`Recent messages:\n${formatMessagesForLlm(ctx.recentMessages)}`);
  }
  return parts.join('\n\n') || '(no messages yet)';
}

export function buildReplyUserMessage(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: Record<string, unknown>;
}): string {
  return `Extracted context so far:
${JSON.stringify(params.extractedContext, null, 2)}

${formatConversationBlock(params.conversation)}

Reply to the latest user message.`;
}

export function buildContextUserMessage(conversation: IdeationChatLlmConversationContext): string {
  return `${formatConversationBlock(conversation)}`;
}

export function buildReadinessUserMessage(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: Record<string, unknown>;
  totalUserMessageCount: number;
}): string {
  return `Total user messages in session: ${params.totalUserMessageCount}

Extracted context:
${JSON.stringify(params.extractedContext, null, 2)}

${formatConversationBlock(params.conversation)}`;
}

export function buildTurnStateUserMessage(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: Record<string, unknown>;
  totalUserMessageCount: number;
}): string {
  return `Total user messages in session: ${params.totalUserMessageCount}

Prior extracted context (merge/update from conversation):
${JSON.stringify(params.extractedContext, null, 2)}

${formatConversationBlock(params.conversation)}`;
}

export function buildDevelopedSummaryUserMessage(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: Record<string, unknown>;
}): string {
  return `Extracted context:
${JSON.stringify(params.extractedContext, null, 2)}

Full conversation (summary + recent):
${formatConversationBlock(params.conversation)}`;
}

export function buildDraftUserMessage(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: Record<string, unknown>;
  developedSummary: { overview: string; points: string[] };
}): string {
  return `Confirmed brief:
${params.developedSummary.overview}

Points:
${params.developedSummary.points.map((p) => `- ${p}`).join('\n')}

Extracted context:
${JSON.stringify(params.extractedContext, null, 2)}

Conversation reference:
${formatConversationBlock(params.conversation)}

Write the final LinkedIn post.`;
}

export function buildConversationSummaryUserMessage(params: {
  priorSummary: string | null;
  messages: IdeationChatMessageDto[];
  extractedContext: Record<string, unknown>;
}): string {
  const prior = params.priorSummary?.trim()
    ? `Prior rolling summary:\n${params.priorSummary.trim()}\n\n`
    : '';
  return `${prior}Extracted context snapshot:
${JSON.stringify(params.extractedContext, null, 2)}

New transcript batch to merge into the summary:
${formatMessagesForLlm(params.messages)}`;
}
