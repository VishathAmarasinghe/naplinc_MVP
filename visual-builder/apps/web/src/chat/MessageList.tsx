import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, Loader2 } from 'lucide-react';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import { Message, MessageContent } from '@/components/ui/message';
import { CopyChangesView, LaneView } from './AgentTranscript.tsx';
import { ChangeCard } from './ChangeCard.tsx';
import type { ChatItem } from './chatStore.ts';
import type { AssistantTurn, Step } from './runReducer.ts';
import { StepList } from './StepList.tsx';

const usd = (n: number) => `$${n.toFixed(5)}`;
/** Within this many pixels of the end, the conversation follows new messages. */
const STICK_PX = 80;

/** Steps the agents' lanes already show: the directions, every draft and polish. */
const shownByLane = (s: Step, turn: AssistantTurn) =>
  (s.node === 'directions' || s.node === 'draft' || s.node === 'polish') && turn.work.lanes.some((l) => l.key === (s.branch ?? s.node) || (s.node === 'directions' && l.key === 'directions'));

type Part = { kind: 'steps'; steps: Step[] } | { kind: 'lane'; key: string };

/** The answer's steps and the agents' lanes, in the order they started; steps in a row stay together. */
function partsOf(turn: AssistantTurn): Part[] {
  const parts: Part[] = [];
  const seen = new Set<string>();
  const order = turn.timeline?.length ? turn.timeline : [...turn.steps.map((_, index) => ({ kind: 'step' as const, index })), ...turn.work.lanes.map((l) => ({ kind: 'lane' as const, key: l.key }))];
  for (const e of order) {
    if (e.kind === 'lane') {
      if (seen.has(e.key) || !turn.work.lanes.some((l) => l.key === e.key)) continue;
      seen.add(e.key);
      parts.push({ kind: 'lane', key: e.key });
      continue;
    }
    const step = turn.steps[e.index];
    if (!step || shownByLane(step, turn)) continue;
    const last = parts.at(-1);
    if (last?.kind === 'steps') last.steps.push(step);
    else parts.push({ kind: 'steps', steps: [step] });
  }
  // Lanes a restored turn knows without their start.
  for (const l of turn.work.lanes) if (!seen.has(l.key)) parts.push({ kind: 'lane', key: l.key });
  return parts;
}

/** One answer of the agents, as one message: steps, the agents' work, the changes, the reply. */
function TurnView({ turn }: { turn: AssistantTurn }) {
  const parts = partsOf(turn);
  return (
    <Message align="start">
      <MessageContent className="gap-3">
        {turn.notes.length > 0 && <StepList steps={[]} notes={turn.notes} />}
        {parts.map((p, i) => {
          if (p.kind === 'steps') return <StepList key={`s${i}`} steps={p.steps} />;
          const lane = turn.work.lanes.find((l) => l.key === p.key)!;
          return <LaneView key={`l${p.key}`} lane={lane} running={turn.running} />;
        })}
        {turn.changes.map((c, i) => <ChangeCard key={i} change={c} reviews={turn.reviews} />)}
        {turn.work.changes && <CopyChangesView changes={turn.work.changes} />}
        {turn.text && <p className="whitespace-pre-wrap">{turn.text}</p>}
        {turn.error && <p role="alert" className="text-destructive">{turn.error}</p>}
        {turn.running && !turn.text && !turn.steps.length && !turn.work.lanes.length && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Thinking</span>
        )}
        {turn.costUsd !== null && turn.costUsd > 0 && <p className="text-xs text-muted-foreground">{usd(turn.costUsd)}</p>}
      </MessageContent>
    </Message>
  );
}

/**
 * The conversation, oldest first, with what the run asks of the user (`after`) as its last message. It follows new
 * messages while you are at the end and keeps your place when you scroll up to read; a button brings you back.
 */
export function MessageList({ items, after }: { items: ChatItem[]; after?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const [away, setAway] = useState(false);

  const toEnd = () => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; };
  useLayoutEffect(() => { if (atEnd.current) toEnd(); });
  useEffect(() => {
    const el = content.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Lanes grow, pictures load and parts open without a new message: follow them too while at the end.
    const ro = new ResizeObserver(() => { if (atEnd.current) toEnd(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
    setAway(!atEnd.current);
  };

  if (!items.length && !after) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Select a part on the canvas and ask for a change, such as “make this bolder”.
      </div>
    );
  }
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={box} onScroll={onScroll} role="log" aria-label="Conversation" className="min-h-0 flex-1 overflow-y-auto">
        <div ref={content} className="flex flex-col gap-5 p-3">
          {items.map((it) => (it.role === 'user'
            ? (
              <Message key={it.id} align="end">
                <MessageContent>
                  <Bubble align="end" variant="primary"><BubbleContent>{it.text}</BubbleContent></Bubble>
                </MessageContent>
              </Message>
            )
            : <TurnView key={it.id} turn={it.turn} />))}
          {after && <Message align="start"><MessageContent>{after}</MessageContent></Message>}
        </div>
      </div>
      {away && (
        <Button type="button" size="icon-sm" variant="outline" aria-label="Go to the newest message"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-background shadow-sm"
          onClick={() => { atEnd.current = true; setAway(false); toEnd(); }}>
          <ArrowDown aria-hidden />
        </Button>
      )}
    </div>
  );
}
