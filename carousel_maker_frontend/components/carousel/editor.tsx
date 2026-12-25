'use client';

import { ArrowLeft, Check, CloudOff, Dices, History, LoaderCircle, MessageSquare, Redo2, Undo2, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMediaQuery } from 'usehooks-ts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/carousel/api';
import { settleGestures } from '@/lib/carousel/gestures';
import { doRedo, doUndo, onCopy, onKeyDown, onPaste } from '@/lib/carousel/keys';
import { closeProject, connectionIsBack, dismiss, lookForChanges, notify, openProject, renameLocal, useCarousel } from '@/lib/carousel/store';
import { keepTyping } from '@/lib/carousel/typing';
import { useUi } from '@/lib/carousel/ui';
import { surpriseMe } from '@/lib/carousel/whole';
import { cn } from '@/lib/utils';
import '@/lib/carousel/testing';
import { lookAgain, useChat } from '@/lib/carousel/chat/chat';
import { useStage } from '@/lib/carousel/stage';
import { Making } from './making/making';
import { ChatSidebar } from './chat/chat-sidebar';
import { ExportButton, ExportDialog } from './export-dialog';
import { ToCheck } from './to-check';
import { HistoryDialog } from './history';
import { TemplateDialog } from './template-dialog';
import { LeftSidebar } from './left-sidebar';
import { PartBar } from './part-bar';
import { SlideRail } from './slide-rail';

/** Half-done work goes into the queue, which the browser keeps, before the tab can disappear. */
function keepAll(): void { settleGestures(); keepTyping(); }

export function Editor({ projectId }: { projectId: string }) {
  const ready = useCarousel((s) => s.loaded?.projectId === projectId);
  const problem = useCarousel((s) => s.problem);
  const wide = useMediaQuery('(min-width: 1280px)', { initializeWithValue: false, defaultValue: true });
  const canDrag = useMediaQuery('(min-width: 1024px)', { initializeWithValue: false, defaultValue: true });
  const chat = useUi((s) => s.chat);
  const panelOpen = useUi((s) => s.left) ?? wide;
  const positionOpen = useUi((s) => s.position);
  const beside = useMediaQuery('(min-width: 768px)', { initializeWithValue: false, defaultValue: true });
  // In a small window one side at a time, so that the slide stays in full view: a panel folds the chat away, the chat closes the panel.
  const setChat = (on: boolean) => useUi.setState({ chat: on, ...(on && !wide ? { left: false, position: false } : {}) });
  const stage = useStage();
  // Until the carousel is finished its slides are only looked at: no tools, no shortcuts.
  const editing = ready && stage === 'edit';
  const showChat = (wide || (ready && !editing) || !(panelOpen || positionOpen)) && (chat ?? canDrag);

  useEffect(() => { void openProject(projectId); return closeProject; }, [projectId]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'hidden') keepAll(); else { void lookForChanges(); void lookAgain(); } };
    window.addEventListener('pagehide', keepAll);
    window.addEventListener('online', connectionIsBack);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pagehide', keepAll);
      window.removeEventListener('online', connectionIsBack);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (!editing) return;
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  }, [editing]);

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
      {ready && !editing ? null : <LeftSidebar open={panelOpen} beside={beside} />}
      <main className="relative flex min-w-0 flex-1 flex-col bg-muted/30">
        {ready && stage !== 'edit' ? (
          <>
            <TopBar chat={showChat} onChat={() => setChat(true)} making />
            <div className="relative flex min-h-0 flex-1 flex-col"><Making stage={stage} /><Notices /></div>
          </>
        ) : ready ? (
          <>
            <TopBar chat={showChat} onChat={() => setChat(true)} />
            <div className="relative flex min-h-0 flex-1 flex-col">
              <PartBar />
              <SlideRail canDrag={canDrag} />
              <NothingYet />
              <Notices />
            </div>
            <HistoryDialog />
            <ExportDialog />
            <TemplateDialog />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center"><LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Opening" /></div>
        )}
      </main>
      {showChat ? <ChatSidebar onFold={() => setChat(false)} /> : null}
    </div>
  );
}

function TopBar({ chat, onChat, making }: { chat: boolean; onChat: () => void; /** The slides are not there yet. */ making?: boolean }) {
  const scope = useUi((s) => s.scope);
  const working = useChat((s) => !!s.live);
  const canUndo = useCarousel((s) => s.view?.canUndo ?? false);
  const canRedo = useCarousel((s) => s.view?.canRedo ?? false);
  return (
    <header className="z-30 flex h-[57px] shrink-0 items-center gap-3 border-b border-border bg-card px-4">
      {making ? <Button asChild variant="ghost" size="icon"><Link href="/" aria-label="Your carousels" title="Your carousels"><ArrowLeft /></Link></Button> : null}
      <ProjectName />
      {making ? null : <SaveState />}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {making ? null : <>
        <ToCheck />
        <Button variant="secondary" size="sm" className="mx-1" aria-label="Surprise me" title={`New colours, fonts and background for ${scope === 'all' ? 'all slides' : 'this slide'}`} onClick={surpriseMe}><Dices /><span className="hidden xl:inline">Surprise me</span></Button>
        <Button variant="ghost" size="icon" aria-label="Versions" title="Older versions" onClick={() => useUi.setState({ history: true })}><History /></Button>
        <Button variant="ghost" size="icon" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={doUndo}><Undo2 /></Button>
        <Button variant="ghost" size="icon" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={doRedo}><Redo2 /></Button>
        <ExportButton />
        </>}
        {chat ? null : <Button variant="ghost" size="icon" aria-label="Show the chat" title={working ? 'The agents are working' : undefined} onClick={onChat}>{working ? <LoaderCircle className="animate-spin" /> : <MessageSquare />}</Button>}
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
