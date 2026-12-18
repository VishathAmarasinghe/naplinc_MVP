'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControl,
  FormControlLabel,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  confirmPlanEditChatRun,
  createPlanEditChatSession,
  declinePlanEditChatRun,
  listPlanEditChatSessions,
  type PlanEditChatSessionSummary,
} from '@/services/contentPlanningApi';
import { consumePlanEditChatStream, type PlanEditChatStreamEvent } from '@/services/planEditChatStream';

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
        { signal: abortRef.current.signal }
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
    <Stack sx={{ height: '100%', minHeight: 0 }} spacing={1}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 0.5 }}>
        <FormControl size="small" sx={{ minWidth: 140, flex: 1 }}>
          <InputLabel id="nappy-session-label">Session</InputLabel>
          <Select
            labelId="nappy-session-label"
            label="Session"
            value={sessionId ?? ''}
            disabled={sessionsLoading || sessions.length === 0}
            onChange={(e) => setSessionId(String(e.target.value))}
          >
            {sessions.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {(s.title || 'Chat').slice(0, 36)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button size="small" variant="outlined" onClick={() => void handleNewSession()}>
          New
        </Button>
      </Stack>

      <FormControlLabel
        control={
          <Switch
            checked={useKnowledge}
            onChange={(e) => setUseKnowledge(e.target.checked)}
            size="small"
          />
        }
        label="Use plan knowledge (RAG)"
      />

      {goal || topic ? (
        <Typography variant="caption" color="text.secondary" sx={{ px: 0.5 }}>
          Plan: {topic || '—'} · {goal?.slice(0, 120) || '—'}
        </Typography>
      ) : null}

      {sessionsLoading ? <LinearProgress /> : null}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          p: 1,
          bgcolor: 'action.hover',
        }}
      >
        <Stack spacing={1}>
          {reasoningStream.trim() ? (
            <Box
              sx={{
                alignSelf: 'stretch',
                maxWidth: '100%',
                px: 1,
                py: 0.75,
                borderRadius: 1,
                bgcolor: (t) => alpha(t.palette.text.primary, 0.04),
                border: 1,
                borderColor: 'divider',
              }}
            >
              <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" sx={{ mb: 0.5 }}>
                Thought
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                {reasoningStream.trim()}
              </Typography>
            </Box>
          ) : null}
          {lines.map((line, i) =>
            line.kind === 'user' ? (
              <Box key={i} sx={{ alignSelf: 'flex-end', maxWidth: '92%' }}>
                <Typography
                  variant="body2"
                  sx={{
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    px: 1,
                    py: 0.75,
                    borderRadius: 1,
                  }}
                >
                  {line.text}
                </Typography>
              </Box>
            ) : line.kind === 'assistant' ? (
              <Box key={i} sx={{ alignSelf: 'flex-start', maxWidth: '92%' }}>
                <Typography
                  variant="body2"
                  sx={{ bgcolor: 'background.paper', px: 1, py: 0.75, borderRadius: 1 }}
                >
                  {line.text}
                </Typography>
              </Box>
            ) : line.kind === 'agent_step' ? (
              <Typography key={i} variant="caption" color="text.secondary">
                Step · {line.label}
                {line.status ? ` (${line.status})` : ''}
              </Typography>
            ) : (
              <Typography key={i} variant="caption" color="text.secondary">
                Tool · {line.name}
                {line.detail ? ` — ${line.detail}` : ''}
              </Typography>
            )
          )}
          {streaming ? (
            <Typography
              variant="body2"
              sx={{ alignSelf: 'flex-start', fontStyle: 'italic', color: 'text.secondary' }}
            >
              {streaming}
            </Typography>
          ) : null}
        </Stack>
      </Box>

      {pending ? (
        <Stack
          spacing={0.75}
          sx={{
            p: 1,
            border: 1,
            borderColor: 'warning.main',
            borderRadius: 1,
            bgcolor: (t) => alpha(t.palette.warning.main, 0.12),
          }}
        >
          <Typography variant="subtitle2" fontWeight={700}>
            Proposed edit
          </Typography>
          <Typography variant="body2">{pending.summary}</Typography>
          {pending.changedPaths.length ? (
            <Stack direction="row" gap={0.5} flexWrap="wrap">
              {pending.changedPaths.slice(0, 12).map((p) => (
                <Chip key={p} size="small" label={p} variant="outlined" />
              ))}
            </Stack>
          ) : null}
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="contained"
              color="success"
              disabled={applyBusy}
              onClick={() => void handleApply()}
            >
              Apply
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={applyBusy}
              onClick={() => void handleDecline()}
            >
              Decline
            </Button>
          </Stack>
        </Stack>
      ) : null}

      {error ? (
        <Typography variant="caption" color="error">
          {error}
        </Typography>
      ) : null}

      <Stack direction="row" spacing={1} alignItems="flex-end">
        <TextField
          fullWidth
          multiline
          minRows={2}
          maxRows={6}
          size="small"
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
          variant="contained"
          disabled={running || !sessionId || !input.trim()}
          onClick={() => void handleSend()}
          sx={{ minWidth: 88, height: 40 }}
        >
          {running ? <CircularProgress size={22} color="inherit" /> : 'Send'}
        </Button>
      </Stack>
    </Stack>
  );
}
