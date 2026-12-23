import type { AgentsV2StreamEvent, UserBrief } from "@/types/agentsV2Events";
import { isAgentsV2StreamEvent } from "@/types/agentsV2Events";
import { parseSseBuffer } from "@/lib/api/agentsV2Stream";

const API_BASE =
  process.env.NEXT_PUBLIC_INFOGRAPHICS_API_URL ?? "http://localhost:4100";

export type StartStrategySessionResult = {
  sessionId: string;
  topic: string;
  status: string;
};

export async function startStrategySession(params: {
  topic?: string;
  message?: string;
  audience?: string;
  tone?: string;
  bullets?: string[];
  canvasPreset?: UserBrief["canvasPreset"];
}): Promise<StartStrategySessionResult> {
  const response = await fetch(`${API_BASE}/api/agents-v2/strategy/session/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      (body as { error?: string }).error ??
        `Failed to start strategy session (${response.status})`
    );
  }
  return response.json() as Promise<StartStrategySessionResult>;
}

export type StreamStrategySessionOptions = {
  signal?: AbortSignal;
  onEvent: (event: AgentsV2StreamEvent) => void;
  onError?: (error: Error) => void;
  onDone?: () => void;
};

async function consumeSseStream(
  response: Response,
  options: StreamStrategySessionOptions
): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) {
    const error = new Error("Response body is not readable");
    options.onError?.(error);
    throw error;
  }

  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const { events, remainder } = parseSseBuffer(buffer);
      buffer = remainder;

      for (const event of events) {
        options.onEvent(event);
      }
    }

    if (buffer.trim()) {
      const { events } = parseSseBuffer(`${buffer}\n\n`);
      for (const event of events) {
        options.onEvent(event);
      }
    }

    options.onDone?.();
  } catch (err) {
    if (options.signal?.aborted) {
      options.onDone?.();
      return;
    }
    const error =
      err instanceof Error ? err : new Error("Strategy stream interrupted");
    options.onError?.(error);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function streamStrategySessionMessage(
  sessionId: string,
  message: string,
  options: StreamStrategySessionOptions
): Promise<void> {
  const url = `${API_BASE}/api/agents-v2/strategy/session/${encodeURIComponent(sessionId)}/message/stream`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
      signal: options.signal,
    });
  } catch (err) {
    const error =
      err instanceof Error
        ? err
        : new Error("Failed to connect to strategy session stream");
    options.onError?.(error);
    throw error;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(
      (body as { error?: string }).error ??
        `Strategy message stream failed (${response.status})`
    );
    options.onError?.(error);
    throw error;
  }

  await consumeSseStream(response, options);
}

export async function streamApproveAndDesign(
  sessionId: string,
  options: StreamStrategySessionOptions
): Promise<void> {
  const url = `${API_BASE}/api/agents-v2/strategy/session/${encodeURIComponent(sessionId)}/approve-and-design/stream`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
      signal: options.signal,
    });
  } catch (err) {
    const error =
      err instanceof Error
        ? err
        : new Error("Failed to connect to approve-and-design stream");
    options.onError?.(error);
    throw error;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(
      (body as { error?: string }).error ??
        `Approve and design stream failed (${response.status})`
    );
    options.onError?.(error);
    throw error;
  }

  await consumeSseStream(response, options);
}

export async function streamStrategySessionDesign(
  sessionId: string,
  options: StreamStrategySessionOptions
): Promise<void> {
  const url = `${API_BASE}/api/agents-v2/strategy/session/${encodeURIComponent(sessionId)}/design/stream`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
      signal: options.signal,
    });
  } catch (err) {
    const error =
      err instanceof Error
        ? err
        : new Error("Failed to connect to design stream");
    options.onError?.(error);
    throw error;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(
      (body as { error?: string }).error ??
        `Design stream failed (${response.status})`
    );
    options.onError?.(error);
    throw error;
  }

  await consumeSseStream(response, options);
}

export async function streamStrategySessionCompile(
  sessionId: string,
  options: StreamStrategySessionOptions
): Promise<void> {
  const url = `${API_BASE}/api/agents-v2/strategy/session/${encodeURIComponent(sessionId)}/compile/stream`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
      signal: options.signal,
    });
  } catch (err) {
    const error =
      err instanceof Error
        ? err
        : new Error("Failed to connect to strategy compile stream");
    options.onError?.(error);
    throw error;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(
      (body as { error?: string }).error ??
        `Strategy compile stream failed (${response.status})`
    );
    options.onError?.(error);
    throw error;
  }

  await consumeSseStream(response, options);
}

export function parseStrategyStreamEvent(raw: unknown): AgentsV2StreamEvent | null {
  if (isAgentsV2StreamEvent(raw)) return raw;
  return null;
}
