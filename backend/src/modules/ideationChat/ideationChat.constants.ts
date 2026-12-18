export const IDEATION_CHAT_READINESS_THRESHOLD = 0.62;

export const IDEATION_CHAT_MIN_USER_MESSAGES_FOR_GENERATE = 2;

/** Verbatim messages kept at the tail for every LLM call (plus rolling summary for older turns). */
export const IDEATION_CHAT_RECENT_MESSAGE_WINDOW = 16;

/** When this many older messages are not yet in the summary, run compaction. */
export const IDEATION_CHAT_SUMMARIZE_BATCH_SIZE = 8;

/** @deprecated Use IDEATION_CHAT_RECENT_MESSAGE_WINDOW + conversation summary instead. */
export const IDEATION_CHAT_LLM_MESSAGE_WINDOW = IDEATION_CHAT_RECENT_MESSAGE_WINDOW;

export const IDEATION_CHAT_LINKEDIN_CHAR_MAX = 3000;
