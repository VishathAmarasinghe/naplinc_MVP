/** Read linked Ideation Chat session id from a post generation run intake payload. */
export function getIdeationChatSessionIdFromIntake(intake: unknown): string | null {
  if (!intake || typeof intake !== 'object') return null;
  const id = (intake as Record<string, unknown>).ideationChatSessionId;
  if (typeof id !== 'string') return null;
  const trimmed = id.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isIdeationChatRun(intake: unknown): boolean {
  if (!intake || typeof intake !== 'object') return false;
  const source = (intake as Record<string, unknown>).source;
  return source === 'ideation_chat' || getIdeationChatSessionIdFromIntake(intake) != null;
}
