'use client';

import { ArrowDown, CheckIcon, History, LoaderCircle, PanelRightClose, SquarePen } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import { Message, MessageContent } from '@/components/ui/message';
import type { About } from '@/lib/carousel/api';
import { load, loadOlder, newChat, openChat, send, showAbout, useChat, type Entry } from '@/lib/carousel/chat/chat';
import type { Flow, Turn } from '@/lib/carousel/chat/turn';
import { useStage } from '@/lib/carousel/stage';
import { AskView, ChangeView, OtherCarousel, StoppedCard, TemplateView } from './cards';
import { Composer, Picture } from './composer';
import { ChatHistory } from './history';
import { LaneView, StepView, WordChanges } from './transcript';

export function ChatSidebar({ onFold }: { onFold: () => void }) {
  const name = useChat((s) => s.chats.find((c) => c.id === s.chatId)?.name);
  const list = useChat((s) => s.list);
  const ready = useChat((s) => !!s.projectId);
  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-border bg-card" aria-label="Chat">
      <div className="flex h-[57px] shrink-0 items-center gap-0.5 border-b border-border pr-2 pl-4">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={name}>{list ? 'Conversations' : name ?? 'New conversation'}</span>
        <Button variant="ghost" size="icon" aria-label="New conversation" title="New conversation about this carousel" disabled={!ready} onClick={() => newChat()}><SquarePen /></Button>
        <Button variant="ghost" size="icon" aria-label="Conversations" title="All conversations" aria-pressed={list} disabled={!ready} onClick={() => useChat.setState({ list: !list })}><History /></Button>
        <Button variant="ghost" size="icon" aria-label="Fold the chat away" title="Fold the chat away" onClick={onFold}><PanelRightClose /></Button>
      </div>
      {!ready ? null : list ? <ChatHistory /> : <><Talk /><Composer /></>}
    </aside>
  );
}

/** This near the end, the conversation follows what is new. */
const NEAR = 80;

function Talk() {
  const chatId = useChat((s) => s.chatId);
  const old = useChat((s) => s.entries);
  const live = useChat((s) => s.live);
  const from = useChat((s) => s.from);
  const loading = useChat((s) => s.loading);
  const failed = useChat((s) => !!s.problem && !s.chatId);
  const elsewhere = useChat((s) => (s.live && s.live.chatId !== s.chatId ? s.chats.find((c) => c.id === s.live!.chatId)?.name ?? 'another conversation' : null));
  const entries = live?.chatId === chatId ? [...old, live.entry] : old;
  const empty = useStage() === 'start';
  const box = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const at = useRef({ away: false, first: '', height: 0, chat: '' });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const first = entries[0]?.key ?? '';
    // Older messages came in above: what is read stays where it is.
    if (at.current.chat === chatId && at.current.first && first !== at.current.first && at.current.away) el.scrollTop += el.scrollHeight - at.current.height;
    else if (!at.current.away || at.current.chat !== chatId) el.scrollTop = el.scrollHeight;
    at.current = { ...at.current, first, height: el.scrollHeight, chat: chatId };
  });
  const onScroll = () => {
    const el = box.current!;
    const far = el.scrollHeight - el.scrollTop - el.clientHeight > NEAR;
    at.current.away = far;
    setAway(far);
    if (el.scrollTop < 40 && from && far) void loadOlder();
  };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {elsewhere ? <p className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-2 text-xs"><LoaderCircle className="size-3.5 shrink-0 animate-spin" aria-hidden /><span className="min-w-0">The agents are working in <button type="button" className="font-medium underline underline-offset-2" onClick={() => void openChat(live!.chatId)}>{elsewhere}</button></span></p> : null}
      <div ref={box} onScroll={onScroll} role="log" aria-label="Messages" aria-busy={loading} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {from ? <Button variant="ghost" size="sm" className="self-center" disabled={loading} onClick={() => void loadOlder()}>Show older messages</Button> : null}
        {entries.map((e, i) => <EntryView key={e.key} entry={e} last={i === entries.length - 1} />)}
        {failed ? <div className="m-auto text-center"><p className="mb-2 text-sm text-muted-foreground">The conversations could not be loaded.</p><Button size="sm" variant="secondary" onClick={() => void load()}>Try again</Button></div>
          : loading && !entries.length ? <LoaderCircle className="m-auto size-5 animate-spin text-muted-foreground" aria-label="Loading" />
            : !entries.length ? <p className="m-auto max-w-60 text-center text-sm leading-relaxed text-muted-foreground">{empty ? 'Write an idea or paste your notes. The agents write the words first and show them to you before anything is drawn.' : 'Say what should be different. The agents see your carousel, the open slide and what you selected.'}</p> : null}
      </div>
      {away ? <Button variant="secondary" size="icon-sm" aria-label="To the newest message" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-border shadow" onClick={() => { box.current!.scrollTop = box.current!.scrollHeight; }}><ArrowDown /></Button> : null}
    </div>
  );
}

function EntryView({ entry: e, last }: { entry: Entry; last: boolean }) {
  if (e.role === 'note') return <p data-note className="text-center text-xs text-muted-foreground">{e.text}</p>;
  return (
    <div data-turn className="flex flex-col gap-3">
      {e.text ? (
        <Message align="end">
          <MessageContent className="gap-1">
            {e.about?.pictures?.length ? <div data-slot="pictures" className="flex flex-wrap justify-end gap-1.5">{e.about.pictures.map((p) => <Picture key={p.id} id={p.id} name={p.name} />)}</div> : null}
            {e.button ? <p data-slot="answer" className="text-xs text-muted-foreground">{e.text}</p> : <Bubble align="end" variant="muted"><BubbleContent>{e.text}</BubbleContent></Bubble>}
            {e.about ? <AboutLink about={e.about} /> : null}
          </MessageContent>
        </Message>
      ) : null}
      {e.turn ? <TurnView entry={e} turn={e.turn} last={last} /> : null}
    </div>
  );
}

function AboutLink({ about: a }: { about: About }) {
  const parts = a.parts?.map((p) => p.name).join(', ');
  if (!parts && !a.slide) return null;
  return <button type="button" data-slot="about" title="Show it on the slide" onClick={() => showAbout(a)} className="max-w-full truncate text-xs text-muted-foreground hover:text-foreground hover:underline">{parts ? `${parts}${a.slide ? ` on slide ${a.slide.no}` : ''}` : `Slide ${a.slide!.no}`}</button>;
}

function TurnView({ entry, turn: t, last }: { entry: Entry; turn: Turn; last: boolean }) {
  const run = useChat((s) => s.run);
  const stopped = useChat((s) => s.stopped);
  const busy = useChat((s) => !!s.live);
  // Only the newest question of a carousel that still waits can be answered.
  const open = last && !t.running && run?.status === 'interrupted' && run.runId === t.runId ? run.runId : null;
  const goesOn = last && !t.running && stopped && stopped.runId === t.runId ? stopped : null;
  const lastAsk = t.flow.findLastIndex((f) => f.kind === 'ask');
  const at = t.flow.at(-1);
  // Something that moves says already that they work.
  const quiet = !(at?.kind === 'lane' && !t.lanes[at.key]?.done) && !(at?.kind === 'step' && !at.result && at.tool) && !(at?.kind === 'line' && !at.done);
  return (
    <div className="flex min-w-0 flex-col gap-3 text-sm">
      {t.flow.map((f, i) => <FlowView key={i} item={f} turn={t} runId={i === lastAsk ? open : null} />)}
      {t.text ? <p data-answer className="whitespace-pre-wrap wrap-break-word">{t.text}</p> : null}
      {t.running && quiet ? <Shimmer as="span" duration={1.5} className="self-start text-xs">Thinking…</Shimmer> : null}
      {goesOn ? <StoppedCard run={goesOn} /> : t.error ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-destructive">{t.error}</p>
          {last && !entry.button && entry.text ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void send(entry)}>Try again</Button> : null}
        </div>
      ) : null}
    </div>
  );
}

function FlowView({ item: f, turn, runId }: { item: Flow; turn: Turn; runId: string | null }) {
  switch (f.kind) {
    case 'step': return <StepView step={f} live={turn.running} />;
    case 'lane': { const lane = turn.lanes[f.key]; return lane ? <LaneView lane={lane} running={turn.running} /> : null; }
    case 'line': return <p className="flex items-center gap-1.5 text-xs text-muted-foreground">{f.done ? <><CheckIcon className="size-3.5 shrink-0" aria-hidden />{f.text}</> : <Shimmer as="span" duration={1.5}>{f.text}</Shimmer>}</p>;
    case 'change': return <ChangeView change={f.change} />;
    case 'view': return <TemplateView view={f} />;
    case 'other': return <OtherCarousel text={f.text} />;
    case 'words': return <WordChanges changes={f.changes} />;
    case 'ask': return <AskView ask={f.ask} runId={runId} />;
  }
}
