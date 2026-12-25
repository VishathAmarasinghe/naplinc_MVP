'use client';

import { ArrowLeft, Pencil, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ChatInfo } from '@/lib/carousel/api';
import { openChat, putInBin, refreshList, renameChat, useChat } from '@/lib/carousel/chat/chat';
import { cn } from '@/lib/utils';

const DAY = 86_400_000;
/** "14:05" today, "Mon 14:05" this week, then the date. */
function when(at: string): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const age = new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0);
  return age <= 0 ? time : age < 7 * DAY ? `${d.toLocaleDateString([], { weekday: 'short' })} ${time}` : d.toLocaleDateString();
}

/** All conversations of this carousel, the last used first. */
export function ChatHistory() {
  const all = useChat((s) => s.chats);
  const [words, setWords] = useState('');
  const [found, setFound] = useState<ChatInfo[] | null>(null);
  // `all` is in the list of what it follows, so that a renamed or deleted one changes here too.
  useEffect(() => {
    const q = words.trim();
    let live = true;
    const t = setTimeout(() => void (q ? refreshList(q) : Promise.resolve(null)).then((x) => { if (live) setFound(x); }).catch(() => {}), q ? 200 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [words, all]);
  const list = words.trim() && found ? found : all;
  const [there, gone] = [list.filter((c) => !c.deletedAt), list.filter((c) => c.deletedAt)];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <Button variant="ghost" size="sm" className="self-start" onClick={() => useChat.setState({ list: false })}><ArrowLeft />Back to the chat</Button>
      <div className="relative">
        <Search className="absolute top-2 left-2.5 size-4 text-muted-foreground" aria-hidden />
        <Input aria-label="Search the conversations" placeholder="Search names and messages" value={words} onChange={(e) => setWords(e.target.value)} className="pl-8" />
      </div>
      {there.length ? <ul aria-label="Conversations" className="flex flex-col gap-1">{there.map((c) => <Row key={c.id} chat={c} />)}</ul> : <p className="p-3 text-center text-sm text-muted-foreground">{words.trim() ? 'Nothing found.' : 'No conversations yet.'}</p>}
      {gone.length ? (
        <section aria-label="Deleted conversations" className="flex flex-col gap-1 border-t border-border pt-3">
          <h3 className="px-2 text-xs font-medium text-muted-foreground">Deleted, kept for 30 days</h3>
          {gone.map((c) => <div key={c.id} className="flex items-center gap-2 px-2 text-sm text-muted-foreground"><span className="min-w-0 flex-1 truncate">{c.name}</span><Button size="sm" variant="ghost" onClick={() => void putInBin(c.id, false)}>Put back</Button></div>)}
        </section>
      ) : null}
    </div>
  );
}

function Row({ chat: c }: { chat: ChatInfo }) {
  const open = useChat((s) => s.chatId === c.id);
  const working = useChat((s) => s.live?.chatId === c.id);
  const [name, setName] = useState<string | null>(null);
  if (name !== null) {
    const done = () => { setName(null); void renameChat(c.id, name); };
    return <li><Input autoFocus aria-label="Name of the conversation" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setName(null); }} /></li>;
  }
  return (
    <li className={cn('group/row flex items-center rounded-lg hover:bg-muted', open && 'bg-muted')}>
      <button type="button" aria-current={open || undefined} onClick={() => void openChat(c.id)} className="min-w-0 flex-1 px-2 py-1.5 text-left">
        <span className="block truncate text-sm">{c.name}</span>
        <span className="block text-xs text-muted-foreground">{working ? 'The agents are working' : `${when(c.usedAt)}${c.changes ? ` · ${c.changes} ${c.changes === 1 ? 'change' : 'changes'}` : ''}`}</span>
      </button>
      <span className="flex opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100">
        <Button variant="ghost" size="icon-sm" aria-label={`Rename “${c.name}”`} title="Rename" onClick={() => setName(c.name)}><Pencil /></Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete “${c.name}”`} title="Delete. The slides stay as they are" disabled={working} onClick={() => void putInBin(c.id, true)}><Trash2 /></Button>
      </span>
    </li>
  );
}
