import type { ContentPlanningAgent2StreamEvent } from '@/services/contentPlanningAgent2Stream';

export type TimelineRowKind = 'phase' | 'tool' | 'route' | 'reasoning';

export type TimelineRow = {
  id: string;
  kind: TimelineRowKind;
  title: string;
  subtitle?: string;
  status: 'active' | 'done' | 'error';
  meta?: { agent?: string; toolName?: string; toolCallId?: string };
};

let idSeq = 0;
const nextId = () => `tl-${++idSeq}`;

export function humanizeToolName(raw: string): string {
  const s = raw.replace(/\.tool$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!s) return 'Tool';
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function humanizeGraphNode(node: string): string {
  return node
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function findLastActivePhaseIndex(rows: TimelineRow[], agent: string, label: string): number {
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]!;
    if (
      r.kind === 'phase' &&
      r.status === 'active' &&
      r.meta?.agent === agent &&
      r.title === label
    ) {
      return i;
    }
  }
  return -1;
}

function findLastActiveToolIndex(
  rows: TimelineRow[],
  toolCallId: string | undefined,
  toolName: string
): number {
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]!;
    if (r.kind !== 'tool' || r.status !== 'active') continue;
    if (toolCallId && r.meta?.toolCallId === toolCallId) return i;
    if (!toolCallId && r.meta?.toolName === toolName) return i;
  }
  return -1;
}

/**
 * Fold SSE events into a vertical “chain of thought” list (latest active rows pulse in UI).
 */
export function applyPlanningTimelineEvent(
  rows: TimelineRow[],
  ev: ContentPlanningAgent2StreamEvent
): TimelineRow[] {
  const next = [...rows];

  switch (ev.type) {
    case 'agent_step': {
      const agent = typeof ev.agent === 'string' ? ev.agent : '';
      const label = typeof ev.label === 'string' ? ev.label : '';
      const status = ev.status;
      if (!label) return next;

      if (status === 'running') {
        next.push({
          id: nextId(),
          kind: 'phase',
          title: label,
          status: 'active',
          meta: { agent },
        });
        return next;
      }

      if (status === 'completed' || status === 'failed') {
        const idx = findLastActivePhaseIndex(next, agent, label);
        if (idx >= 0) {
          const patch = { ...next[idx]!, status: status === 'failed' ? ('error' as const) : ('done' as const) };
          next[idx] = patch;
        }
        return next;
      }

      return next;
    }

    case 'agent_reasoning_summary': {
      const summary = typeof ev.summary === 'string' ? ev.summary.trim() : '';
      if (!summary) return next;
      next.push({
        id: nextId(),
        kind: 'reasoning',
        title: 'Insight',
        subtitle: summary,
        status: 'done',
        meta: { agent: typeof ev.agent === 'string' ? ev.agent : undefined },
      });
      return next;
    }

    case 'orchestrator_route': {
      const route = typeof ev.pendingRoute === 'string' ? ev.pendingRoute : '';
      if (!route) return next;
      const rationale =
        typeof ev.rationale === 'string' && ev.rationale.trim() ? ev.rationale.trim() : undefined;
      next.push({
        id: nextId(),
        kind: 'route',
        title: `Routing → ${humanizeGraphNode(route)}`,
        subtitle: rationale,
        status: 'done',
      });
      return next;
    }

    case 'orchestrator_tool_stream': {
      const toolName = typeof ev.toolName === 'string' ? ev.toolName : 'tool';
      const kind = typeof ev.event === 'string' ? ev.event : '';
      const callId = typeof ev.toolCallId === 'string' ? ev.toolCallId : undefined;
      const label = humanizeToolName(toolName);

      if (kind === 'on_tool_start') {
        next.push({
          id: nextId(),
          kind: 'tool',
          title: label,
          subtitle: 'Running…',
          status: 'active',
          meta: { toolName, toolCallId: callId },
        });
        return next;
      }

      if (kind === 'on_tool_end') {
        const idx = findLastActiveToolIndex(next, callId, toolName);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx]!,
            status: 'done',
            subtitle: 'Completed',
          };
        }
        return next;
      }

      if (kind === 'on_tool_error') {
        const idx = findLastActiveToolIndex(next, callId, toolName);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx]!,
            status: 'error',
            subtitle: 'Failed',
          };
        } else {
          next.push({
            id: nextId(),
            kind: 'tool',
            title: label,
            subtitle: 'Failed',
            status: 'error',
            meta: { toolName, toolCallId: callId },
          });
        }
        return next;
      }

      /* on_tool_event — lightweight signal only */
      if (kind === 'on_tool_event') {
        next.push({
          id: nextId(),
          kind: 'tool',
          title: `${label} (event)`,
          subtitle: 'Working…',
          status: 'done',
          meta: { toolName, toolCallId: callId },
        });
      }

      return next;
    }

    case 'error': {
      const msg = typeof ev.message === 'string' && ev.message.trim() ? ev.message.trim() : 'Run failed';
      next.push({
        id: nextId(),
        kind: 'phase',
        title: 'Planner stopped',
        subtitle: msg,
        status: 'error',
      });
      return next;
    }

    default:
      return next;
  }
}
