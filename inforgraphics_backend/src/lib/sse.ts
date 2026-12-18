import type { Request, Response } from "express";

/**
 * Abort in-flight work only when the client actually disconnects.
 * Do NOT use `req.on("close")` — it often fires after the POST body is read,
 * which kills long SSE handlers immediately (e.g. curl -N).
 */
export function bindSseClientDisconnectAbort(
  req: Request,
  res: Response,
  abortController: AbortController
): () => void {
  const onDisconnect = () => {
    if (abortController.signal.aborted) return;
    if (res.writableFinished || res.writableEnded) return;
    abortController.abort();
  };

  const onAborted = () => {
    if (req.aborted) onDisconnect();
  };

  req.on("aborted", onAborted);
  res.on("close", onDisconnect);

  return () => {
    req.removeListener("aborted", onAborted);
    res.removeListener("close", onDisconnect);
  };
}

export function initSseResponse(res: Response): void {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }
}

export function writeSse(res: Response, payload: object): void {
  if (res.writableEnded) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}
