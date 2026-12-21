/** 429, 5xx, timeouts and dropped connections are worth retrying; anything else is not. */
export function isRetryable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: string; name?: string; message?: string };
  if (typeof e.status === 'number') return e.status === 429 || e.status >= 500;
  if (e.code && ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN'].includes(e.code)) return true;
  if (e.name && /timeout|connection/i.test(e.name)) return true;
  return /timed? ?out/i.test(e.message ?? '');
}

/** The request ran out of time (our own timeout or the server's), as opposed to a refusal, a rate limit or a 5xx. */
export function isTimeout(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: string; name?: string; message?: string };
  if (e.status === 408 || e.status === 504) return true;
  if (typeof e.status === 'number') return false;
  return e.code === 'ETIMEDOUT' || /timeout/i.test(e.name ?? '') || /timed? ?out/i.test(e.message ?? '');
}

/** Waits before retry 1 and retry 2. */
export const RETRY_DELAYS_MS = [1000, 3000] as const;

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
