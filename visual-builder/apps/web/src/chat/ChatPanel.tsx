import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useProject } from '../state/projectStore.ts';
import { useChat } from './chatStore.ts';
import { MessageList } from './MessageList.tsx';

/** The agent chat: the conversation and the composer. The canvas selection goes with every message. */
export function Chat() {
  const projectId = useProject((s) => s.meta?.id);
  const selection = useProject((s) => s.selection);
  const { items, running, load, send } = useChat();
  const [draft, setDraft] = useState('');

  useEffect(() => { if (projectId) void load(projectId); }, [projectId, load]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || running) return;
    setDraft('');
    void send(text);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MessageList items={items} />
      <form onSubmit={submit} className="flex flex-col gap-1.5 border-t p-3">
        <div className="flex items-end gap-2">
          <Textarea aria-label="Message" placeholder={projectId ? 'Ask for a change…' : 'Open a project first'} value={draft}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} disabled={!projectId} rows={2} maxLength={4000}
            className="max-h-40 min-h-10 resize-none" />
          <Button type="submit" size="icon" aria-label="Send" disabled={!projectId || running || !draft.trim()}><ArrowUp /></Button>
        </div>
        <p className="text-xs text-muted-foreground">{selection ? `About: ${selection.nodeId}${selection.itemId ? `/${selection.itemId}` : ''}` : 'Nothing selected'}</p>
      </form>
    </div>
  );
}
