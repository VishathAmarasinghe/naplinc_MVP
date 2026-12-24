'use client';

import { Check, CloudOff, LoaderCircle, MessageSquare, PanelLeftOpen, PanelRightClose, Redo2, Undo2, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMediaQuery } from 'usehooks-ts';
import { Button } from '@/components/ui/button';
import { deletePart } from '@/lib/carousel/actions';
import { api } from '@/lib/carousel/api';
import { endGesture, inGesture, nudgeBy, settleGestures } from '@/lib/carousel/gestures';
import { above } from '@/lib/carousel/pick';
import { activeDoc } from '@/lib/carousel/slides';
import { closeProject, connectionIsBack, dismiss, goBy, lookForChanges, notify, openProject, redo, renameLocal, select, undo, useCarousel } from '@/lib/carousel/store';
import { keepTyping, stopTyping } from '@/lib/carousel/typing';
import { cn } from '@/lib/utils';
import '@/lib/carousel/testing';
import { LeftSidebar } from './left-sidebar';
import { PartBar } from './part-bar';
import { SlideRail } from './slide-rail';

const step = (action: () => void) => () => { settleGestures(); stopTyping(); action(); };
const doUndo = step(undo);
const doRedo = step(redo);

function onKeyDown(e: KeyboardEvent): void {
  const t = e.target as HTMLElement | null;
  if (t?.closest('input, textarea, select, [contenteditable], [role=dialog], [role=menu]')) return;
  const { selection, view } = useCarousel.getState();
  if (!view) return;
  const cmd = e.metaKey || e.ctrlKey;
  if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? doRedo : doUndo)(); return; }
  if (cmd && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
  if (cmd || e.altKey) return;
  const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
  if (arrow) {
    if (selection) { e.preventDefault(); const by = e.shiftKey ? 10 : 1; nudgeBy(selection, arrow[0] * by, arrow[1] * by); }
    else if (arrow[0]) { e.preventDefault(); goBy(arrow[0] as 1 | -1); }
    return;
  }
  if (e.key === 'Escape') {
    if (inGesture()) { endGesture(false); return; }
    settleGestures();
    const doc = activeDoc();
    if (selection) select(doc ? above(doc, selection) : null);
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
    e.preventDefault();
    deletePart(selection);
  }
}

/** Half-done work goes into the queue, which the browser keeps, before the tab can disappear. */
function keepAll(): void { settleGestures(); keepTyping(); }

export function Editor({ projectId }: { projectId: string }) {
  const ready = useCarousel((s) => s.loaded?.projectId === projectId);
  const problem = useCarousel((s) => s.problem);
  const wide = useMediaQuery('(min-width: 1280px)', { initializeWithValue: false, defaultValue: true });
  const canDrag = useMediaQuery('(min-width: 1024px)', { initializeWithValue: false, defaultValue: true });
  const [left, setLeft] = useState<boolean | null>(null);
  const [chat, setChat] = useState<boolean | null>(null);
  const showLeft = left ?? wide;
  const showChat = chat ?? canDrag;

  useEffect(() => { void openProject(projectId); return closeProject; }, [projectId]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'hidden') keepAll(); else void lookForChanges(); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pagehide', keepAll);
    window.addEventListener('online', connectionIsBack);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pagehide', keepAll);
      window.removeEventListener('online', connectionIsBack);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (problem) {
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="max-w-sm text-sm text-muted-foreground">{problem.text}</p>
        <div className="flex gap-2">
          {problem.kind === 'failed' ? <Button onClick={() => void openProject(projectId)}>Try again</Button> : null}
          <Button asChild variant="secondary"><Link href="/">Your carousels</Link></Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-svh w-full overflow-hidden bg-background">
      {showLeft ? <LeftSidebar onFold={() => setLeft(false)} /> : null}
      <main className="relative flex min-w-0 flex-1 flex-col bg-muted/30">
        {ready ? (
          <>
            <TopBar left={showLeft} chat={showChat} onLeft={() => setLeft(true)} onChat={() => setChat(true)} />
            <div className="relative flex min-h-0 flex-1 flex-col">
              <PartBar />
              <SlideRail canDrag={canDrag} />
              <NothingYet />
              <Notices />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center"><LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Opening" /></div>
        )}
      </main>
      {showChat ? <ChatSidebar onFold={() => setChat(false)} /> : null}
    </div>
  );
}

function TopBar({ left, chat, onLeft, onChat }: { left: boolean; chat: boolean; onLeft: () => void; onChat: () => void }) {
  const canUndo = useCarousel((s) => s.view?.canUndo ?? false);
  const canRedo = useCarousel((s) => s.view?.canRedo ?? false);
  return (
    <header className="z-30 flex h-[57px] shrink-0 items-center gap-3 border-b border-border bg-card px-4">
      {left ? null : <Button variant="ghost" size="icon" aria-label="Show the sidebar" onClick={onLeft}><PanelLeftOpen /></Button>}
      <ProjectName />
      <SaveState />
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={doUndo}><Undo2 /></Button>
        <Button variant="ghost" size="icon" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={doRedo}><Redo2 /></Button>
        {chat ? null : <Button variant="ghost" size="icon" aria-label="Show the chat" onClick={onChat}><MessageSquare /></Button>}
      </div>
    </header>
  );
}

function ProjectName() {
  const name = useCarousel((s) => s.view?.meta.name ?? '');
  const id = useCarousel((s) => s.loaded?.projectId ?? '');
  const [text, setText] = useState<string | null>(null);
  const send = () => {
    const next = text?.trim();
    setText(null);
    if (!next || next === name) return;
    renameLocal(next);
    void api.rename(id, next).catch((e: Error) => { renameLocal(name); notify(`The name could not be saved: ${e.message}`); });
  };
  return (
    <input
      aria-label="Name of the carousel" value={text ?? name} maxLength={80} onChange={(e) => setText(e.target.value)} onBlur={send}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(null); }}
      className="min-w-0 max-w-80 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold outline-none hover:border-border focus-visible:border-ring"
    />
  );
}

function SaveState() {
  const status = useCarousel((s) => s.view?.status ?? 'saved');
  const waiting = useCarousel((s) => s.view?.waiting ?? 0);
  const [Icon, text] = status === 'saved' ? [Check, 'Saved'] : status === 'saving' ? [LoaderCircle, 'Saving'] : [CloudOff, `Offline, ${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting`];
  return (
    <span role="status" data-save={status} className={cn('flex shrink-0 items-center gap-1.5 text-xs', status === 'offline' ? 'text-destructive' : 'text-muted-foreground')}>
      <Icon className={cn('size-3.5', status === 'saving' && 'animate-spin')} />{text}
    </span>
  );
}

function NothingYet() {
  const empty = useCarousel((s) => s.view?.design.pages.every((p) => !p.root.children?.length) ?? false);
  return empty ? (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
      <p className="max-w-xs rounded-xl border border-border bg-card p-4 text-center text-sm text-muted-foreground shadow-md">Nothing is drawn in this carousel yet.</p>
    </div>
  ) : null;
}

function Notices() {
  const notices = useCarousel((s) => s.notices);
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-16 z-50 flex flex-col items-center gap-2 px-4">
      {notices.map((n) => (
        <div key={n.id} className="pointer-events-auto flex max-w-md items-start gap-3 rounded-lg border border-border bg-popover px-3 py-2 text-sm shadow-lg">
          <span>{n.text}</span>
          <button type="button" aria-label="Close" onClick={() => dismiss(n.id)} className="mt-0.5 text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}

function ChatSidebar({ onFold }: { onFold: () => void }) {
  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-border bg-card" aria-label="Chat">
      <div className="flex h-[57px] items-center justify-between border-b border-border px-4">
        <span className="text-sm font-semibold">Chat</span>
        <Button variant="ghost" size="icon" aria-label="Fold the chat away" onClick={onFold}><PanelRightClose /></Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
        <MessageSquare className="size-6 opacity-60" />
        <p className="text-sm leading-relaxed">Here you will talk to the agents about this carousel. The chat is not connected yet; until then you edit by hand.</p>
      </div>
    </aside>
  );
}
