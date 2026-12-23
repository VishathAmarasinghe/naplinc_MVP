'use client';

import * as React from 'react';
import {
  confirmPlanEditChatRun,
  createPlanEditChatSession,
  declinePlanEditChatRun,
  listPlanEditChatSessions,
  type PlanEditChatSessionSummary,
} from '@/services/contentPlanningApi';
import {
  consumePlanEditChatStream,
  type PlanEditChatStreamEvent,
} from '@/services/planEditChatStream';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { OptionSelect } from '@/components/ui/option-select';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

export type NappyPlanEditChatPanelProps = {
  workspaceId: string;
  planId: string;
  topic?: string;
  goal?: string;
  onPlanApplied: () => void | Promise<void>;
};

type ChatLine =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; name: string; detail?: string }
  | { kind: 'agent_step'; label: string; status?: string };

type PendingProposal = {
  runId: string;
  summary: string;
  ops: unknown[];
  changedPaths: string[];
};

export function NappyPlanEditChatPanel({
  workspaceId,
  planId,
  topic,
  goal,
  onPlanApplied,
}: NappyPlanEditChatPanelProps) {
  const [sessions, setSessions] = React.useState<PlanEditChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [sessionsLoading, setSessionsLoading] = React.useState(true);
  const [input, setInput] = React.useState('');
  const [lines, setLines] = React.useState<ChatLine[]>([]);
  const [streaming, setStreaming] = React.useState('');
  const [reasoningStream, setReasoningStream] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [pending, setPending] = React.useState<PendingProposal | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [applyBusy, setApplyBusy] = React.useState(false);
  const [useKnowledge, setUseKnowledge] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setSessionsLoading(true);
      setError(null);
      try {
        const { sessions: list } = await listPlanEditChatSessions(workspaceId, planId);
        if (cancelled) return;
        setSessions(list);
        if (list.length === 0) {
          const { session } = await createPlanEditChatSession(workspaceId, planId);
          if (cancelled) return;
          setSessions([session]);
          setSessionId(session.id);
        } else {
          setSessionId((prev) => (prev && list.some((s) => s.id === prev) ? prev : list[0]!.id));
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load sessions');
      } finally {
        if (!cancelled) setSessionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, planId]);

  const handleNewSession = async () => {
    setError(null);
    try {
      const title = topic ? `Edit: ${topic.slice(0, 40)}` : undefined;
      const { session } = await createPlanEditChatSession(workspaceId, planId, { title });
      setSessions((prev) => [session, ...prev]);
      setSessionId(session.id);
      setLines([]);
      setPending(null);
      setStreaming('');
      setReasoningStream('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create session');
    }
  };

  const appendLine = (line: ChatLine) => {
    setLines((prev) => [...prev, line]);
  };

  const handleSend = async () => {
    const msg = input.trim();
    if (!msg || !sessionId || running) return;
    setInput('');
    setError(null);
    setPending(null);
    setStreaming('');
    setReasoningStream('');
    appendLine({ kind: 'user', text: msg });
    setRunning(true);
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    let assistantBuf = '';

    const onEvent = (ev: PlanEditChatStreamEvent) => {
      if (ev.type === 'reasoning_delta' && ev.text) {
        setReasoningStream((prev) => prev + ev.text);
      }
      if (ev.type === 'reasoning_summary' && ev.text) {
        setReasoningStream((prev) => (prev ? `${prev}\n` : '') + ev.text);
      }
      if (ev.type === 'assistant_delta' && ev.text) {
        assistantBuf += ev.text;
        setStreaming(assistantBuf);
      }
      if (ev.type === 'agent_step' && ev.label) {
        appendLine({ kind: 'agent_step', label: ev.label, status: ev.status });
      }
      if (ev.type === 'tool_call_started' && ev.toolName) {
        appendLine({ kind: 'tool', name: ev.toolName, detail: 'started' });
      }
      if (ev.type === 'tool_call_completed' && ev.toolName) {
        appendLine({
          kind: 'tool',
          name: ev.toolName,
          detail: ev.preview ? ev.preview.slice(0, 120) : 'done',
        });
      }
      if (ev.type === 'tool_call_error' && ev.toolName) {
        appendLine({
          kind: 'tool',
          name: ev.toolName,
          detail: ev.message ? `error: ${ev.message.slice(0, 120)}` : 'error',
        });
      }
      if (ev.type === 'patch_proposed' && ev.chatRunId) {
        setPending({
          runId: ev.chatRunId,
          summary: ev.summary ?? 'Proposed changes',
          ops: ev.ops ?? [],
          changedPaths: ev.changedPaths ?? [],
        });
      }
      if (ev.type === 'error' && ev.message) {
        setError(ev.message);
      }
    };

    try {
      await consumePlanEditChatStream(
        workspaceId,
        planId,
        sessionId,
        { message: msg, useKnowledgeRetrieval: useKnowledge },
        onEvent,
        { signal: abortRef.current.signal },
      );
      if (assistantBuf.trim()) {
        appendLine({ kind: 'assistant', text: assistantBuf.trim() });
      }
      setStreaming('');
      setReasoningStream('');
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        /* ignore */
      } else {
        setError(e instanceof Error ? e.message : 'Stream failed');
      }
    } finally {
      setRunning(false);
    }
  };

  const handleApply = async () => {
    if (!pending?.runId) return;
    setApplyBusy(true);
    setError(null);
    try {
      await confirmPlanEditChatRun(workspaceId, planId, pending.runId);
      setPending(null);
      await onPlanApplied();
      appendLine({ kind: 'assistant', text: 'Changes applied to your plan.' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Apply failed');
    } finally {
      setApplyBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!pending?.runId) return;
    setApplyBusy(true);
    setError(null);
    try {
      await declinePlanEditChatRun(workspaceId, planId, pending.runId);
      setPending(null);
      appendLine({ kind: 'assistant', text: 'Draft discarded.' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decline failed');
    } finally {
      setApplyBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 h-full min-h-0">
      <div className="flex gap-2 items-center px-1">
        <OptionSelect
          aria-label="Session"
          size="sm"
          className="min-w-0 flex-1"
          placeholder="Session"
          options={sessions.map((s) => ({ value: s.id, label: (s.title || 'Chat').slice(0, 36) }))}
          value={sessionId}
          onValueChange={setSessionId}
          disabled={sessionsLoading || sessions.length === 0}
        />
        <Button variant="outline" size="sm" onClick={() => void handleNewSession()}>
          New
        </Button>
      </div>

      <Field orientation="horizontal" className="px-1">
        <Switch
          id="nappy-use-knowledge"
          size="sm"
          checked={useKnowledge}
          onCheckedChange={setUseKnowledge}
        />
        <FieldLabel htmlFor="nappy-use-knowledge" className="font-normal">
          Use plan knowledge (RAG)
        </FieldLabel>
      </Field>

      {goal || topic ? (
        <span className="text-xs text-muted-foreground px-1">
          Plan: {topic || '—'} · {goal?.slice(0, 120) || '—'}
        </span>
      ) : null}

      {sessionsLoading ? <Progress value={null} /> : null}

      <div className="flex-1 min-h-0 overflow-auto border rounded-lg p-2 bg-muted">
        <div className="flex flex-col gap-2">
          {reasoningStream.trim() ? (
            <div className="self-stretch max-w-full px-2 py-1.5 rounded-lg bg-foreground/4 border">
              <span className="text-xs text-muted-foreground font-medium block mb-1">Thought</span>
              <span className="text-xs text-muted-foreground whitespace-pre-wrap">
                {reasoningStream.trim()}
              </span>
            </div>
          ) : null}
          {lines.map((line, i) =>
            line.kind === 'user' ? (
              <div className="self-end max-w-[92%]" key={i}>
                <p className="text-sm bg-primary text-primary-foreground px-2 py-1.5 rounded-lg">
                  {line.text}
                </p>
              </div>
            ) : line.kind === 'assistant' ? (
              <div className="self-start max-w-[92%]" key={i}>
                <p className="text-sm bg-card px-2 py-1.5 rounded-lg">{line.text}</p>
              </div>
            ) : line.kind === 'agent_step' ? (
              <span className="text-xs text-muted-foreground" key={i}>
                Step · {line.label}
                {line.status ? ` (${line.status})` : ''}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground" key={i}>
                Tool · {line.name}
                {line.detail ? ` — ${line.detail}` : ''}
              </span>
            ),
          )}
          {streaming ? (
            <p className="text-sm self-start italic text-muted-foreground">{streaming}</p>
          ) : null}
        </div>
      </div>

      {pending ? (
        <div className="flex flex-col gap-1.5 p-2 border border-warning rounded-lg bg-warning/12">
          <h6 className="text-sm font-semibold">Proposed edit</h6>
          <p className="text-sm">{pending.summary}</p>
          {pending.changedPaths.length ? (
            <div className="flex gap-1 flex-wrap">
              {pending.changedPaths.slice(0, 12).map((p) => (
                <Badge variant="outline" key={p}>
                  {p}
                </Badge>
              ))}
            </div>
          ) : null}
          <div className="flex gap-2">
            <Button size="sm" disabled={applyBusy} onClick={() => void handleApply()}>
              Apply
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={applyBusy}
              onClick={() => void handleDecline()}
            >
              Decline
            </Button>
          </div>
        </div>
      ) : null}

      {error ? <span className="text-xs text-destructive">{error}</span> : null}

      <div className="flex gap-2 items-end">
        <Textarea
          rows={2}
          placeholder="Ask Nappy to refine hooks, tone, or structure…"
          value={input}
          disabled={running || !sessionId}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
        />
        <Button
          className="min-w-22"
          disabled={running || !sessionId || !input.trim()}
          onClick={() => void handleSend()}
        >
          {running ? <Spinner /> : 'Send'}
        </Button>
      </div>
    </div>
  );
}
