import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useChat } from '../chat/chatStore.ts';
import { PlatformToggle, type Platform } from '../chat/PlatformToggle.tsx';

/** The most the chat takes in one message. */
const MAX = 4000;

/** The first message of a new post: the two agents start with it, and the editor opens. */
export function StartBox() {
  const startPost = useChat((s) => s.startPost);
  const [text, setText] = useState('');
  const [platform, setPlatform] = useState<Platform>('linkedin');
  const [busy, setBusy] = useState(false);
  const tooLong = text.length > MAX;
  const ready = Boolean(text.trim()) && !tooLong && !busy;

  async function submit(e: FormEvent | KeyboardEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    await startPost(text.trim(), platform);
    setBusy(false);
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="rounded-2xl border bg-background p-3 shadow-lg shadow-black/5 focus-within:border-ring">
      <Textarea autoFocus aria-label="Your idea" placeholder="Write your idea, or paste your text…" value={text} disabled={busy} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void submit(e); }}
        className="max-h-72 min-h-20 resize-none border-0 px-1.5 py-1 text-base focus-visible:ring-0 md:text-base" />
      <div className="flex items-center gap-3 pt-2">
        <PlatformToggle value={platform} onChange={setPlatform} disabled={busy} />
        {tooLong && <p role="alert" className="text-xs text-destructive">{(text.length - MAX).toLocaleString('en')} characters too many. The most is {MAX.toLocaleString('en')}.</p>}
        <Button type="submit" size="icon" aria-label="Start" disabled={!ready} className="ml-auto rounded-full">{busy ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}</Button>
      </div>
    </form>
  );
}
