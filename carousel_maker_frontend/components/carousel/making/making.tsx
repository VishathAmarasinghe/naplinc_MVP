'use client';

import { LoaderCircle } from 'lucide-react';
import type { LooksData, WordsData } from '@/lib/carousel/api';
import { giveUp, useChat } from '@/lib/carousel/chat/chat';
import { laneStatus } from '@/lib/carousel/chat/turn';
import type { Stage } from '@/lib/carousel/stage';
import { Button } from '@/components/ui/button';
import { DrawingView } from './drawing-view';
import { LooksView, LooksComing } from './looks-view';
import { StartView } from './start-view';
import { WordsView } from './words-view';

/** The middle while a carousel is made: what needs room to look at. The conversation beside it says who works at what. */
export function Making({ stage }: { stage: Exclude<Stage, 'edit'> }) {
  const run = useChat((s) => s.run);
  switch (stage) {
    case 'opening': return <Opening />;
    case 'start': return <StartView />;
    case 'writing': return <Writing />;
    case 'words': return <WordsView key={`${run!.runId}/${(run!.interrupt!.data as WordsData).storyline.version}`} run={run!} />;
    case 'looks': return run?.status === 'interrupted' && run.interrupt?.kind === 'pick_concept' ? <LooksView key={run.updatedAt} run={run} data={run.interrupt.data as LooksData} /> : <LooksComing />;
    case 'drawing': return <DrawingView />;
    case 'stopped': return <Middle><p className="text-sm font-medium">This work was broken off</p><p className="text-sm text-muted-foreground">What was finished is saved. “Go on” in the chat takes it up from there.</p></Middle>;
  }
}

const Middle = ({ children }: { children: React.ReactNode }) => <div className="m-auto flex max-w-sm flex-col items-center gap-2 p-6 text-center">{children}</div>;

function Opening() {
  const failed = useChat((s) => !!s.problem);
  return failed ? <Middle><p className="text-sm font-medium">Your carousel could not be loaded</p><p className="text-sm text-muted-foreground">Nothing is lost. “Try again” in the chat asks the server once more.</p></Middle>
    : <Middle><LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Loading" /></Middle>;
}

function Writing() {
  const asks = useChat((s) => s.run?.status === 'interrupted' && s.run.interrupt?.kind === 'question');
  const lane = useChat((s) => s.live?.entry.turn?.lanes.words);
  if (asks) return <Middle><p className="text-sm font-medium">The content agent has a question</p><p className="text-sm text-muted-foreground">Answer it in the chat, or skip it.</p></Middle>;
  return (
    <Middle>
      <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-hidden />
      <p role="status" className="text-sm font-medium">{lane && !lane.done ? laneStatus(lane) : 'The agents are working…'}</p>
      <p className="text-sm text-muted-foreground">The words come first. You read and change them before anything is drawn.</p>
    </Middle>
  );
}

/** The line over what is asked, with what can be done about it. */
export function StepHead({ title, about, children }: { title: string; about: string; children?: React.ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-6 py-3">
      <div className="min-w-0 flex-1 basis-64"><h2 className="text-sm font-semibold">{title}</h2><p className="text-xs text-muted-foreground">{about}</p></div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** Back to the start box: nothing was drawn on the slides yet, so nothing of them is lost. */
export function StartOver({ runId }: { runId: string }) {
  const busy = useChat((s) => !!s.live);
  return <Button variant="ghost" size="sm" disabled={busy} title="Leave these and begin with another idea" onClick={() => void giveUp(runId)}>Start over</Button>;
}
