import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useProject } from '../state/projectStore.ts';
import type { Engine } from '../api.ts';
import { BriefReview } from './BriefReview.tsx';
import { useChat } from './chatStore.ts';
import { ConceptPicker } from './ConceptPicker.tsx';
import { CopyReview } from './CopyReview.tsx';
import { EngineToggle } from './EngineToggle.tsx';
import { PlatformToggle, type Platform } from './PlatformToggle.tsx';
import { useGeneration } from './generationStore.ts';
import { MessageList } from './MessageList.tsx';
import { PolishCard } from './PolishCard.tsx';
import { QuestionCard } from './QuestionCard.tsx';
import { StoppedRunCard } from './StoppedRunCard.tsx';

/**
 * What the generation run asks of the user, as the agents' last message in the conversation (its question, the words or
 * the brief review, the picker, the polish) with a way to stop the run; or, for a run a server stop broke off, a way to
 * continue it.
 */
function RunCards() {
  const { interrupt, ready, designing, showPreview, cancel, runId, engine, drafting, polishing, finishPolish, stopped, discardStopped } = useGeneration();
  const { running, resume, continueRun } = useChat();
  let card = null;
  if (interrupt?.kind === 'question') card = <QuestionCard data={interrupt.data} busy={running} onAnswer={(answer) => void resume({ kind: 'question', answer })} />;
  else if (interrupt?.kind === 'approve_brief') card = <BriefReview data={interrupt.data} busy={running} onContinue={(v) => void resume(v)} />;
  else if (interrupt?.kind === 'approve_copy') card = <CopyReview key={interrupt.data.copy.version} data={interrupt.data} busy={running} onAnswer={(v) => void resume(v)} />;
  else if (polishing) card = <PolishCard polishing={polishing} onFinish={() => void finishPolish()} />;
  else if (interrupt?.kind === 'pick_concept' || designing || ready.length) {
    card = (
      <ConceptPicker cards={interrupt?.kind === 'pick_concept' ? interrupt.data.concepts : null} ready={ready} waiting={interrupt?.kind === 'pick_concept'} busy={running}
        onPreview={(id) => void showPreview(id)} onMore={() => void resume({ kind: 'pick_concept', action: 'more' })} team={engine === 'team'} drafting={drafting} />
    );
  } else if (stopped && !runId) {
    return <StoppedRunCard run={stopped} busy={running} onContinue={() => void continueRun()} onDiscard={() => void discardStopped()} />;
  }
  if (!card) return null;
  return (
    <div className="flex flex-col gap-1">
      {card}
      {runId && <Button type="button" size="xs" variant="ghost" className="self-start text-muted-foreground" onClick={() => void cancel()}>Cancel run</Button>}
    </div>
  );
}

/** Whether the run asks something of the user now: then it is the conversation's last message. */
function useRunCardShown(): boolean {
  const { interrupt, ready, designing, polishing, stopped, runId } = useGeneration();
  return Boolean(interrupt || polishing || designing || ready.length || (stopped && !runId));
}

/** The agent chat: the conversation and the composer. The canvas selection goes with every message. */
export function Chat() {
  const projectId = useProject((s) => s.meta?.id);
  const selection = useProject((s) => s.selection);
  /** New work is a single post; a carousel made before stays one. */
  const format = useProject((s) => s.design?.format.kind ?? 'single');
  const { items, running, load, send } = useChat();
  const cardShown = useRunCardShown();
  const restore = useGeneration((s) => s.restore);
  const [draft, setDraft] = useState('');
  const [platform, setPlatform] = useState<Platform>('linkedin');
  const [engine, setEngine] = useState<Engine>('team');

  useEffect(() => {
    if (!projectId) return;
    // Its answer is streaming here already: the start page sent the first message, or the user came back to it.
    const chat = useChat.getState();
    if (chat.running && chat.projectId === projectId) return;
    void load(projectId);
    void restore(projectId);
  }, [projectId, load, restore]);
  // A run designing with no stream open here (this tab was reloaded mid-run): check on it until it waits or ends.
  const designing = useGeneration((s) => s.designing);
  const polishing = useGeneration((s) => Boolean(s.polishing));
  const refresh = useGeneration((s) => s.refresh);
  useEffect(() => {
    if ((!designing && !polishing) || running) return;
    const t = setInterval(() => void refresh(), 3000);
    return () => clearInterval(t);
  }, [designing, polishing, running, refresh]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || running) return;
    setDraft('');
    // A carousel is always made by the classic steps (the two agents make single posts only).
    void send(text, format, platform, undefined, format === 'single' ? engine : undefined);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MessageList items={items} after={cardShown ? <RunCards /> : null} />
      <form onSubmit={submit} className="flex flex-col gap-1.5 border-t p-3">
        <div className="flex items-end gap-2">
          <Textarea aria-label="Message" placeholder={projectId ? 'Ask for a change…' : 'Open a project first'} value={draft}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} disabled={!projectId} rows={2} maxLength={4000}
            className="max-h-40 min-h-10 resize-none" />
          <Button type="submit" size="icon" aria-label="Send" disabled={!projectId || running || !draft.trim()}><ArrowUp /></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{selection ? `About: ${selection.nodeId}${selection.itemId ? `/${selection.itemId}` : ''}` : 'Nothing selected'}</p>
          <div className="flex flex-wrap items-center gap-2">
            {format === 'single' && <EngineToggle value={engine} onChange={setEngine} disabled={!projectId || running} />}
            <PlatformToggle value={platform} onChange={setPlatform} disabled={!projectId || running} />
          </div>
        </div>
      </form>
    </div>
  );
}
