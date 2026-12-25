'use client';

import { COPY_LIMITS, HEADLINE_MAX_CHARS, type CopyText } from '@vb/schema';
import { CircleHelp, Images, PenLine, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationDescription, ConfirmationTitle } from '@/components/ai-elements/confirmation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { LooksData, RunInfo, WordsData } from '@/lib/carousel/api';
import { answer, giveUp, goOn, openView, undoChange, useChat } from '@/lib/carousel/chat/chat';
import type { Ask, Change } from '@/lib/carousel/chat/turn';
import { cn } from '@/lib/utils';

/** What the agents ask, where they ask it. Step D gives the words and the looks the room of the middle. */
export function AskView({ ask, runId }: { ask: Ask; runId: string | null }) {
  switch (ask.kind) {
    case 'question': return <QuestionCard data={ask.data as { question: string; reason?: string }} runId={runId} />;
    case 'approve_copy': return <WordsCard data={ask.data as WordsData} runId={runId} />;
    case 'pick_concept': return <LooksCard data={ask.data as LooksData} runId={runId} />;
  }
}
/** `runId` null: it was answered, or it cannot be any more. */
type Card<T> = { data: T; runId: string | null };

const useBusy = () => useChat((s) => !!s.live);

function QuestionCard({ data, runId }: Card<{ question: string; reason?: string }>) {
  const [text, setText] = useState('');
  const busy = useBusy();
  return (
    <Confirmation aria-label="Question" state={runId ? 'requested' : 'accepted'}>
      <ConfirmationTitle icon={<CircleHelp />}>{data.question}</ConfirmationTitle>
      {data.reason ? <ConfirmationDescription>{data.reason}</ConfirmationDescription> : null}
      {runId ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void answer(runId, { kind: 'question', answer: text.trim() }, text.trim()); }}>
          <Input aria-label="Your answer" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} disabled={busy} className="bg-background" />
          <ConfirmationActions>
            <ConfirmationAction type="submit" disabled={busy || !text.trim()}>Answer</ConfirmationAction>
            <ConfirmationAction variant="ghost" disabled={busy} onClick={() => void answer(runId, { kind: 'question', answer: null }, 'You skipped the question')}>Skip</ConfirmationAction>
          </ConfirmationActions>
        </form>
      ) : null}
    </Confirmation>
  );
}

const CTA = 'callToAction';
type Field = { id: string; label: string; text: string; max: number };
/** The words of every slide, in the order they are read. */
function fieldsOf({ storyline: s }: WordsData): { title: string; fields: Field[] }[] {
  const field = (t: CopyText, label: string, max: number = COPY_LIMITS.textChars): Field => ({ id: t.id, label, text: t.text, max });
  return s.slides.map((x, i) => ({
    title: `Slide ${i + 1}`,
    fields: [
      field(x.title, `Title of slide ${i + 1}`, HEADLINE_MAX_CHARS),
      ...(i ? [] : s.coverOptions.map((o, k) => field(o, `Other title ${k + 1} for the cover`, HEADLINE_MAX_CHARS))),
      ...x.texts.map((t, k) => field(t, `Text ${k + 1} of slide ${i + 1}`)),
      ...(i === s.slides.length - 1 && s.callToAction !== null ? [{ id: CTA, label: 'Call to action', text: s.callToAction, max: COPY_LIMITS.textChars }] : []),
    ],
  }));
}

function WordsCard({ data, runId }: Card<WordsData>) {
  const slides = fieldsOf(data);
  const all = slides.flatMap((s) => s.fields);
  const [values, setValues] = useState<Record<string, string>>({});
  const [comment, setComment] = useState('');
  const busy = useBusy();
  const now = (f: Field) => (values[f.id] ?? f.text).trim();
  const edits = all.filter((f) => now(f) !== f.text).map((f) => ({ id: f.id, text: now(f) }));
  const wrong = all.some((f) => !now(f) || now(f).length > f.max);
  const { version } = data.copy;
  const own = edits.length ? `, with ${edits.length} ${edits.length === 1 ? 'text' : 'texts'} of your own` : '';
  return (
    <Confirmation aria-label="The words" state={runId ? 'requested' : 'accepted'} className="gap-3">
      <ConfirmationTitle icon={<PenLine />}>{runId ? 'Check the words' : 'The words'}</ConfirmationTitle>
      {runId ? <ConfirmationDescription>Nothing is drawn yet. Change any text here, or say below what should be different.</ConfirmationDescription> : null}
      {data.open.length ? <div role="alert" className="flex gap-1.5 rounded-md border border-amber-500/40 p-2 text-xs"><TriangleAlert className="size-3.5 shrink-0 text-amber-600" aria-hidden /><ul className="space-y-1">{data.open.map((o) => <li key={o}>{o}</li>)}</ul></div> : null}
      <ol className="flex flex-col gap-3">
        {slides.map((s) => (
          <li key={s.title} className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{s.title}</span>
            {s.fields.map((f, i) => {
              const over = now(f).length > f.max;
              if (!runId) return <p key={f.id} className={cn('text-xs', i === 0 && 'text-sm font-medium')}>{f.text}</p>;
              return (
                <div key={f.id}>
                  <Textarea aria-label={f.label} title={f.label} rows={1} value={values[f.id] ?? f.text} disabled={busy} aria-invalid={over || !now(f)} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} className={cn('min-h-0 bg-background py-1 text-xs', i === 0 && 'font-medium')} />
                  {over ? <p className="text-xs text-destructive">{now(f).length - f.max} characters too long</p> : null}
                </div>
              );
            })}
          </li>
        ))}
      </ol>
      {runId ? (
        <>
          <ConfirmationActions><ConfirmationAction disabled={busy || wrong} onClick={() => void answer(runId, { kind: 'approve_copy', action: 'approve', version, edits }, `You approved the words${own}`)}>{edits.length ? `Approve with ${edits.length} ${edits.length === 1 ? 'change' : 'changes'}` : 'Approve the words'}</ConfirmationAction></ConfirmationActions>
          <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
            <Textarea aria-label="What should be different" placeholder="Or: make the titles shorter" rows={1} maxLength={2000} value={comment} disabled={busy} onChange={(e) => setComment(e.target.value)} className="min-h-0 bg-background text-xs" />
            <Button size="sm" variant="secondary" className="self-start" disabled={busy || wrong || !comment.trim()} onClick={() => void answer(runId, { kind: 'approve_copy', action: 'change', version, edits, comment: comment.trim() }, comment.trim())}>Ask for this change</Button>
          </div>
        </>
      ) : null}
    </Confirmation>
  );
}

const noOf = (id: string) => id.replace(/^c/, '');
function LooksCard({ data, runId }: Card<LooksData>) {
  const good = data.concepts.filter((c) => c.thumbnail && c.status !== 'failed');
  const [picked, setPicked] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const busy = useBusy();
  const look = good.find((c) => c.id === picked);
  const mixed = look && cover && cover !== look.id ? cover : null;
  return (
    <Confirmation aria-label="The looks" state={runId ? 'requested' : 'accepted'}>
      <ConfirmationTitle icon={<Images />}>{runId ? 'Pick a look' : 'The looks'}</ConfirmationTitle>
      <div role={runId ? 'radiogroup' : undefined} aria-label="Looks" className="grid grid-cols-3 gap-2">
        {data.concepts.map((c) => {
          const ok = good.includes(c);
          return (
            <button key={c.id} type="button" role={runId ? 'radio' : undefined} aria-checked={runId ? picked === c.id : undefined} aria-label={`Look ${noOf(c.id)}`} title={c.idea} disabled={!runId || busy || !ok} onClick={() => setPicked(c.id)}
              className={cn('flex min-w-0 flex-col gap-1 rounded-md border bg-background p-1 text-left text-xs enabled:hover:border-primary', picked === c.id && 'border-primary ring-2 ring-primary/30')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {ok ? <img src={c.thumbnail} alt="" className="aspect-[4/5] w-full rounded object-cover object-left" /> : <span className="flex aspect-[4/5] items-center p-1 text-muted-foreground">{c.reason ?? 'It could not be drawn'}</span>}
              <span className="line-clamp-2">{noOf(c.id)}. {c.idea}</span>
            </button>
          );
        })}
      </div>
      {runId ? (
        <>
          {look && good.length > 1 ? (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">Cover of
              <select value={mixed ?? look.id} disabled={busy} onChange={(e) => setCover(e.target.value)} className="h-7 rounded-md border border-border bg-background px-1.5 text-foreground">
                {good.map((c) => <option key={c.id} value={c.id}>look {noOf(c.id)}{c.id === look.id ? ' (its own)' : ''}</option>)}
              </select>
            </label>
          ) : null}
          <ConfirmationActions>
            <ConfirmationAction disabled={busy || !look} onClick={() => void (mixed
              ? answer(runId, { kind: 'pick_concept', action: 'mix', conceptId: look!.id, coverOf: mixed }, `You picked the cover of look ${noOf(mixed)} with the slides of look ${noOf(look!.id)}`)
              : answer(runId, { kind: 'pick_concept', action: 'pick', conceptId: look!.id }, `You picked look ${noOf(look!.id)}`))}>{look ? `Use look ${noOf(look.id)}` : 'Use a look'}</ConfirmationAction>
            <ConfirmationAction variant="ghost" disabled={busy} onClick={() => void answer(runId, { kind: 'pick_concept', action: 'more' }, 'You asked for three more looks')}>Three more</ConfirmationAction>
          </ConfirmationActions>
        </>
      ) : null}
    </Confirmation>
  );
}

/** The making of a carousel that a stop of the server broke off. Only the user goes on with it, because it costs. */
export function StoppedCard({ run }: { run: RunInfo }) {
  const busy = useBusy();
  return (
    <Confirmation aria-label="Stopped work">
      <ConfirmationTitle icon={<TriangleAlert />}>This work was broken off</ConfirmationTitle>
      <ConfirmationDescription>The server stopped while the agents were working. What they had finished is saved, and they can go on from there.</ConfirmationDescription>
      <ConfirmationActions>
        <ConfirmationAction disabled={busy} onClick={() => void goOn(run.runId)}>Go on</ConfirmationAction>
        <ConfirmationAction variant="ghost" disabled={busy} onClick={() => void giveUp(run.runId)}>Leave it</ConfirmationAction>
      </ConfirmationActions>
    </Confirmation>
  );
}

/** The agents write a colour of the carousel as `$accent`. */
const plain = (line: string) => line.replace(/\$(?=[a-z])/g, '');
/** What a message changed on the slides, in words, with the way back. */
export function ChangeView({ change: c }: { change: Change }) {
  const undone = useChat((s) => !!c.entryId && s.undone.includes(c.entryId));
  const busy = useBusy();
  const [going, setGoing] = useState(false);
  const split = c.polishFrom ?? c.applied.length;
  const [asked, after] = [c.applied.slice(0, split), c.applied.slice(split)];
  const nothing = !c.applied.length && c.skipped.length > 0;
  return (
    <section aria-label="Change" className="flex flex-col gap-1.5 rounded-md border px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 font-medium">{nothing ? 'Nothing was changed' : c.label}</span>
        {nothing ? null : undone ? <span className="text-muted-foreground">Undone</span> : (
          <Button size="xs" variant="outline" disabled={busy || going} onClick={async () => { setGoing(true); await undoChange(c); setGoing(false); }}>Undo</Button>
        )}
      </div>
      {asked.length || c.skipped.length ? <ul className="flex flex-col gap-0.5">{asked.map((x, i) => <li key={i}>{plain(x)}</li>)}{c.skipped.map((x, i) => <li key={`s${i}`} className="text-muted-foreground">{plain(x)}</li>)}</ul> : null}
      {after.length ? <div className="text-muted-foreground"><span className="font-medium">Also adjusted</span><ul>{after.map((x, i) => <li key={i}>{plain(x)}</li>)}</ul></div> : null}
    </section>
  );
}

/** The slides of a template were asked for in the chat: the user looks at them and decides. */
export function TemplateView({ view }: { view: { slug: string; name: string } }) {
  const busy = useBusy();
  return (
    <section aria-label="Template" className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs">
      <span className="min-w-0 font-medium">The slides of {view.name}</span>
      <Button size="xs" variant="outline" disabled={busy} onClick={() => openView(view.slug)}>See it with my words</Button>
    </section>
  );
}
