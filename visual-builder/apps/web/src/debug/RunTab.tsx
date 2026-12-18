import { useEffect, useState } from 'react';
import type { RunEvent } from '@vb/schema';
import { api, type ShotInfo, type TraceRow } from '../api.ts';
import { useChat } from '../chat/chatStore.ts';
import { useProject } from '../state/projectStore.ts';

type RunData = { events: RunEvent[]; trace: TraceRow[]; shots: ShotInfo[] };
const usd = (n: number) => `$${n.toFixed(5)}`;

/** The last chat run: its model calls (trace), screenshots, events, and totals. */
export function RunTab() {
  const projectId = useProject((s) => s.meta?.id);
  const runId = useChat((s) => s.lastRunId);
  const runSeq = useChat((s) => s.runSeq);
  const [data, setData] = useState<RunData | null>(null);

  useEffect(() => {
    if (!projectId || !runId) {
      setData(null);
      return;
    }
    let live = true;
    Promise.all([api.runEvents(projectId, runId), api.runTrace(projectId, runId), api.runShots(projectId, runId)])
      .then(([events, trace, shots]) => live && setData({ events, trace, shots }))
      .catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [projectId, runId, runSeq]);

  if (!projectId || !runId) return <p className="text-xs text-muted-foreground">No chat run yet.</p>;
  if (!data) return <p className="text-xs text-muted-foreground">Loading run {runId}…</p>;
  const total = data.trace.reduce((s, t) => s + t.usd, 0);
  const ms = data.trace.reduce((s, t) => s + t.ms, 0);
  const reviews = data.events.filter((e): e is Extract<RunEvent, { type: 'design_review' }> => e.type === 'design_review');

  return (
    <div data-testid="run-tab" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto text-xs">
      <p data-testid="run-total">
        Run {runId}: {data.trace.length} model calls, {usd(total)}, {(ms / 1000).toFixed(1)} s model time
      </p>
      <table className="w-full border-collapse text-left">
        <thead className="text-muted-foreground">
          <tr><th>Node</th><th>Model</th><th>Tokens in/cached/out</th><th>Cost</th><th>ms</th><th>Prompt</th></tr>
        </thead>
        <tbody>
          {data.trace.map((t, i) => (
            <tr key={i} data-testid="trace-row" className={t.error ? 'text-destructive' : ''} title={t.error}>
              <td>{t.node}{t.branch ? ` ${t.branch}` : ''}{t.attempt > 1 ? ` (try ${t.attempt})` : ''}</td>
              <td>{t.model}</td>
              <td>{t.inputTokens}/{t.cachedInputTokens}/{t.outputTokens}</td>
              <td>{usd(t.usd)}</td>
              <td>{Math.round(t.ms)}</td>
              <td>v{t.promptVersion}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.shots.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.shots.map((s, i) => (
            <a key={s.name} href={api.shotUrl(projectId, runId, s.name)} target="_blank" rel="noreferrer">
              <img src={api.shotUrl(projectId, runId, s.name)} alt={`Screenshot ${i + 1} of page ${s.pageId}`} className="h-24 rounded border" />
            </a>
          ))}
        </div>
      )}
      {reviews.length > 0 && (
        <div data-testid="run-reviews" className="flex flex-col gap-1">
          {reviews.map((r) => (
            <div key={r.round} data-testid="review-round" className="rounded border p-2">
              <p className="font-medium">
                Design review {r.round}: {r.passed ? 'passed' : 'not passed'} ({Object.entries(r.scores).map(([k, v]) => `${k} ${v}`).join(', ')})
              </p>
              <p className="text-muted-foreground">{r.summary}</p>
              <ul>
                {r.findings.map((f, i) => <li key={i}>{f.priority} {f.pageId}{f.partId ? ` ${f.partId}` : ''}: {f.problem} Fix: {f.fix}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
      <pre data-testid="run-events" className="rounded bg-muted p-2 whitespace-pre-wrap">
        {data.events.map((e) => JSON.stringify(e)).join('\n')}
      </pre>
    </div>
  );
}
