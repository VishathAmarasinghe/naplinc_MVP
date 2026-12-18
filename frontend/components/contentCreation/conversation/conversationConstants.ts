/** Starter prompts on empty state — reduce blank-page anxiety. */
export const CONVERSATION_STARTER_PROMPTS = [
  'I learned something interesting this week.',
  'I have a strong opinion about remote work.',
  'I made a mistake that changed my thinking.',
  'I want to share a startup lesson.',
  'Help me turn an idea into a LinkedIn post.',
] as const;

export const CONVERSATION_READINESS_THRESHOLD = 0.62;

export const CONVERSATION_MIN_USER_MESSAGES_FOR_GENERATE = 2;

export const IDEATION_CHAT_PRODUCT = {
  title: 'Ideation Chat',
  tagline: 'Think out loud with AI and shape your LinkedIn post together.',
  description:
    'A freeform brainstorming space — not a guided interview. Explore ideas, refine your angle, then generate when it feels right.',
} as const;
