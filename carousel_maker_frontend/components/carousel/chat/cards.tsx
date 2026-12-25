'use client';

import { ChevronRight, CircleHelp, LoaderCircle, Plus, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationDescription, ConfirmationTitle } from '@/components/ai-elements/confirmation';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import type { LooksData, RunInfo, WordsData } from '@/lib/carousel/api';
import { answer, giveUp, goOn, keepDraft, openView, undoChange, useChat } from '@/lib/carousel/chat/chat';
import { goodLooks } from '@/lib/carousel/stage';
import { newCarousel } from '@/lib/carousel/start';
import { notify } from '@/lib/carousel/store';
import { fieldsOf } from '@/lib/carousel/words';
import type { Ask, Change } from '@/lib/carousel/chat/turn';

/** What the agents ask, where they ask it. The words and the looks need room, so they are answered in the middle. */
export function AskView({ ask, runId }: { ask: Ask; runId: string | null }) {
  switch (ask.kind) {
    case 'question': return <QuestionCard data={ask.data as { question: string; reason?: string }} runId={runId} />;
    case 'approve_copy': return <WordsLine data={ask.data as WordsData} runId={runId} />;
    case 'pick_concept': return <LooksLine data={ask.data as LooksData} runId={runId} />;
  }
}
/** `runId` null: it was answered, or it cannot be any more. */
type Asked<T> = { data: T; runId: string | null };

const useBusy = () => useChat((s) => !!s.live);

function QuestionCard({ data, runId }: Asked<{ question: string; reason?: string }>) {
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

/** The words stand in the middle while they can be changed. Afterwards they can be read here. */
function WordsLine({ data, runId }: Asked<WordsData>) {
  if (runId) return <NowLine title="Check the words">They are in the middle, slide by slide. Change any text there, or write here what should be different.</NowLine>;
  return (
    <Collapsible>
      <CollapsibleTrigger className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ChevronRight className="size-3.5 transition-transform [[data-panel-open]>&]:rotate-90" aria-hidden />The words, version {data.storyline.version}</CollapsibleTrigger>
      <CollapsibleContent>
        <ol aria-label="The words" className="flex flex-col gap-2 pt-2 pl-5">
          {fieldsOf(data).map((s) => <li key={s.id} className="flex flex-col gap-0.5 text-xs">{s.fields.map((f, i) => <p key={f.id} className={i ? 'text-muted-foreground' : 'font-medium'}>{f.text}</p>)}</li>)}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}

function LooksLine({ data, runId }: Asked<LooksData>) {
  if (runId) return <NowLine title="Pick a look">The looks are in the middle. You can also write “look 2”, “three more”, or “the cover of 1 with the slides of 3”.</NowLine>;
  return (
    <ul aria-label="The looks" className="grid grid-cols-3 gap-2">
      {goodLooks(data).map((c) => (
        <li key={c.id} title={c.idea} className="min-w-0 space-y-1 text-xs text-muted-foreground">
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn by the backend */}
          <img src={Object.values(c.pictures ?? {})[0] ?? c.thumbnail} alt="" className="aspect-4/5 w-full rounded-md border border-border object-cover object-left" />
          <span>Look {c.id.replace(/^c/, '')}</span>
        </li>
      ))}
    </ul>
  );
}
const NowLine = ({ title, children }: { title: string; children: React.ReactNode }) => <div data-now className="space-y-0.5"><p className="text-sm font-medium">{title}</p><p className="text-xs text-muted-foreground">{children}</p></div>;

/** The user asked for a carousel about something else. This one stays as it is; the words go into the start box of a new one. */
export function OtherCarousel({ text }: { text: string }) {
  const router = useRouter();
  const [going, setGoing] = useState(false);
  const go = async () => {
    setGoing(true);
    try { const id = await newCarousel(); keepDraft(id, text); router.push(`/c/${id}`); } catch (e) { setGoing(false); notify(e instanceof Error ? e.message : String(e)); }
  };
  return <Button size="sm" variant="secondary" className="self-start" disabled={going} onClick={() => void go()}>{going ? <LoaderCircle className="animate-spin" /> : <Plus />} Make a new carousel</Button>;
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
