'use client';

import { TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { RunInfo, WordsData } from '@/lib/carousel/api';
import { answer, useChat } from '@/lib/carousel/chat/chat';
import { editsNow, fieldsOf, flushWords, openWords, useWords, writeWord, type Field } from '@/lib/carousel/words';
import { cn } from '@/lib/utils';
import { StartOver, StepHead } from './making';

/** The storyline, slide by slide: every text can be changed, with the facts it rests on beside it. */
export function WordsView({ run }: { run: RunInfo }) {
  const data = run.interrupt!.data as WordsData;
  const projectId = useChat((s) => s.projectId!);
  const busy = useChat((s) => !!s.live);
  const values = useWords((s) => s.values);
  const saved = useWords((s) => s.saved);
  const { version } = data.storyline;
  const open = useWords((s) => s.runId === run.runId && s.version === version);
  useEffect(() => {
    openWords(projectId, run.runId, data, run.draft);
    const keep = () => void flushWords();
    window.addEventListener('pagehide', keep);
    return () => { window.removeEventListener('pagehide', keep); keep(); };
  }, [projectId, run, data]);
  if (!open) return null;

  const slides = fieldsOf(data);
  const facts = new Map(data.facts.map((f) => [f.id, f]));
  const sources = new Map(data.sources.map((s) => [s.id, s]));
  const now = (f: Field) => (values[f.id] ?? f.text).trim();
  const wrong = slides.some((s) => s.fields.some((f) => !now(f) || now(f).length > f.max));
  const edits = editsNow(values);
  const own = edits.length ? `, with ${edits.length} ${edits.length === 1 ? 'text' : 'texts'} of your own` : '';
  return (
    <section aria-label="The words" className="flex min-h-0 flex-1 flex-col">
      <StepHead title="Check the words" about="Nothing is drawn yet. Change any text here, or say in the chat what should be different.">
        <span role="status" className="text-xs text-muted-foreground">{saved === 'saving' ? 'Saving' : saved === 'failed' ? 'Not saved: no connection' : edits.length ? 'Your changes are saved' : ''}</span>
        <StartOver runId={run.runId} />
        <Button disabled={busy || wrong} onClick={() => void answer(run.runId, { kind: 'approve_copy', action: 'approve', version, edits }, `You approved the words${own}`)}>{edits.length ? `Approve with ${edits.length} ${edits.length === 1 ? 'change' : 'changes'}` : 'Approve the words'}</Button>
      </StepHead>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-6 py-6">
          {data.open.length ? <div role="alert" className="mb-6 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden /><ul className="space-y-1">{data.open.map((o) => <li key={o}>{o}</li>)}</ul></div> : null}
          <ol className="divide-y divide-border">
            {slides.map((s) => {
              const used = [...new Set(s.fields.flatMap((f) => f.facts))].flatMap((id) => facts.get(id) ?? []);
              return (
                <li key={s.id} data-words-slide={s.id} className="grid gap-x-8 gap-y-3 py-5 first:pt-0 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium text-muted-foreground">{s.title}</h3>
                    {s.fields.map((f, i) => {
                      const over = now(f).length - f.max;
                      return (
                        <div key={f.id}>
                          {f.label.startsWith('Other title') || f.label === 'Call to action' ? <span className="text-xs text-muted-foreground">{f.label}</span> : null}
                          <Textarea aria-label={f.label} rows={1} value={values[f.id] ?? f.text} disabled={busy} aria-invalid={over > 0 || !now(f)} onChange={(e) => writeWord(f.id, e.target.value)} className={cn('min-h-0 resize-none bg-background', i === 0 && 'text-base font-semibold')} />
                          {over > 0 ? <p className="text-xs text-destructive">{over} characters too long</p> : !now(f) ? <p className="text-xs text-destructive">This text is empty</p> : null}
                        </div>
                      );
                    })}
                  </div>
                  {used.length ? (
                    <div className="space-y-2 md:pt-6">
                      <h4 className="sr-only">What {s.title.toLowerCase()} rests on</h4>
                      <ul className="space-y-3 text-xs leading-relaxed text-muted-foreground">
                        {used.map((f) => { const from = sources.get(f.sourceId); return (
                          <li key={f.id}>
                            <p className="text-foreground">{f.claim}</p>
                            <p>“{f.quote}” {from ? <>· {from.url ? <a href={from.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">{from.publisher ?? from.label}</a> : from.label}</> : null}</p>
                          </li>
                        ); })}
                      </ul>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
