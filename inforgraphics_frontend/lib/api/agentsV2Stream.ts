import type { AgentsV2StreamEvent, UserBrief } from "@/types/agentsV2Events";
import { isAgentsV2StreamEvent } from "@/types/agentsV2Events";

const API_BASE =
  process.env.NEXT_PUBLIC_INFOGRAPHICS_API_URL ?? "http://localhost:4100";

export type StreamAgentsV2Options = {
  signal?: AbortSignal;
  debugTokens?: boolean;
  onEvent: (event: AgentsV2StreamEvent) => void;
  onError?: (error: Error) => void;
  onDone?: () => void;
};

export function parseSseBuffer(buffer: string): {
  events: AgentsV2StreamEvent[];
  remainder: string;
} {
  const events: AgentsV2StreamEvent[] = [];
  const parts = buffer.split("\n\n");
  const remainder = parts.pop() ?? "";

  for (const part of parts) {
    const line = part
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.startsWith("data: "));
    if (!line) continue;

    const json = line.slice("data: ".length);
    if (!json) continue;

    try {
      const parsed: unknown = JSON.parse(json);
      if (isAgentsV2StreamEvent(parsed)) {
        events.push(parsed);
      }
    } catch {
      // skip malformed chunks
    }
  }

  return { events, remainder };
}

export async function streamAgentsV2Pipeline(
  brief: UserBrief,
  options: StreamAgentsV2Options
): Promise<void> {
  const query = options.debugTokens ? "?debugTokens=true" : "";
  const url = `${API_BASE}/api/agents-v2/pipeline/compile/run/stream${query}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(brief),
      signal: options.signal,
    });
  } catch (err) {
    const error =
      err instanceof Error ? err : new Error("Failed to connect to pipeline stream");
    options.onError?.(error);
    throw error;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message =
      (body as { error?: string }).error ??
      `Pipeline stream failed (${response.status})`;
    const error = new Error(message);
    options.onError?.(error);
    throw error;
  }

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
      err instanceof Error ? err : new Error("Pipeline stream interrupted");
    options.onError?.(error);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
