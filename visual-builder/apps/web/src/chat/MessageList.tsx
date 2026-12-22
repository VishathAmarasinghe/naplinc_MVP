import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Message, MessageContent } from '@/components/ui/message';
import { AgentWorkView } from './AgentWorkView.tsx';
import { ChangeCard } from './ChangeCard.tsx';
import type { ChatItem } from './chatStore.ts';
import { StepList } from './StepList.tsx';

const usd = (n: number) => `$${n.toFixed(5)}`;

/** The conversation, oldest first; follows the newest message. */
export function MessageList({ items }: { items: ChatItem[] }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }); }, [items]);

  if (!items.length) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Select a part on the canvas and ask for a change, such as “make this bolder”.
      </div>
    );
  }
  return (
    <div role="log" aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
      {items.map((it) => (it.role === 'user'
        ? (
          <Message key={it.id} align="end">
            <MessageContent>
              <p className="w-fit max-w-[85%] self-end rounded-lg bg-primary px-3 py-2 whitespace-pre-wrap text-primary-foreground">{it.text}</p>
            </MessageContent>
          </Message>
        )
        : (
          <Message key={it.id} align="start">
            <MessageContent>
              <StepList turn={it.turn} />
              <AgentWorkView work={it.turn.work} running={it.turn.running} />
              {it.turn.changes.map((c, i) => <ChangeCard key={i} change={c} reviews={it.turn.reviews} />)}
              {it.turn.text && <p className="whitespace-pre-wrap">{it.turn.text}</p>}
              {it.turn.error && <p role="alert" className="text-destructive">{it.turn.error}</p>}
              {it.turn.running && !it.turn.text && !it.turn.steps.length && !it.turn.work.lanes.length && (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Thinking</span>
              )}
              {it.turn.costUsd !== null && it.turn.costUsd > 0 && <p className="text-xs text-muted-foreground">{usd(it.turn.costUsd)}</p>}
            </MessageContent>
          </Message>
        )))}
      <div ref={end} />
    </div>
  );
}
