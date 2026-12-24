/** 429, 5xx, timeouts and dropped connections are worth retrying; anything else is not. */
export function isRetryable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: string; name?: string; message?: string; cause?: unknown };
  if (typeof e.status === 'number') return e.status === 429 || e.status >= 500;
  if (e.code && ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'EPIPE', 'UND_ERR_SOCKET'].includes(e.code)) return true;
  // A connection lost while the answer comes in: fetch throws TypeError "terminated", with the reason as its cause.
  if (e.name === 'TypeError' && /^(terminated|fetch failed)$/.test(e.message ?? '')) return true;
  if (e.cause && e.cause !== err && isRetryable(e.cause)) return true;
  if (e.name && /timeout|connection/i.test(e.name)) return true;
  return /timed? ?out/i.test(e.message ?? '');
}

/** No money on the account: a 429 like a rate limit, but no waiting helps. */
export function isOutOfCredits(err: unknown): boolean {
  const e = (err ?? {}) as { status?: number; code?: string; message?: string };
  return e.code === 'insufficient_quota' || (e.status === 429 && /no credits remaining|exceeded your current quota/i.test(e.message ?? ''));
}

/** The request ran out of time (our own timeout or the server's), as opposed to a refusal, a rate limit or a 5xx. */
export function isTimeout(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: string; name?: string; message?: string };
  if (e.status === 408 || e.status === 504) return true;
  if (typeof e.status === 'number') return false;
  return e.code === 'ETIMEDOUT' || /timeout/i.test(e.name ?? '') || /timed? ?out/i.test(e.message ?? '');
}

/**
 * Nobody answered, as opposed to an answer that was an error or too slow. A connection that cannot be opened is reported as
 * a timeout too, after about 10 s: `ms`, the time the call took, tells it from our own `timeoutMs`.
 */
export function isLostConnection(err: unknown, ms: number, timeoutMs: number): boolean {
  if (!isRetryable(err) || typeof (err as { status?: number }).status === 'number') return false;
  return !isTimeout(err) || ms < timeoutMs / 2;
}
/** Between two tries while the connection is lost. */
export const LOST_RETRY_MS = 5000;

/** Waits before retry 1 and retry 2. */
export const RETRY_DELAYS_MS = [1000, 3000] as const;

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
