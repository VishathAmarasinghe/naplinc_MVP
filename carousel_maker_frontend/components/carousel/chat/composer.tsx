'use client';

import { nameAll } from '@vb/hands';
import { MESSAGE_MAX } from '@vb/schema';
import { ArrowUp, ImagePlus, LoaderCircle, Square, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { chooseFile } from '@/lib/carousel/add';
import { addPictures, leaveOut, removePicture, send, stopWork, useChat } from '@/lib/carousel/chat/chat';
import { useStage, type Stage } from '@/lib/carousel/stage';
import { StartOptions } from '../making/start-options';
import { useCarousel } from '@/lib/carousel/store';

const pictures = (list: FileList) => Array.from(list).filter((f) => f.type.startsWith('image/'));

const PLACEHOLDER: Partial<Record<Stage, string>> = {
  start: 'An idea, your notes or a link', words: 'What should be different in the words?', looks: '“Look 2”, “three more”, or “the cover of 1 with the slides of 3”', writing: 'Your answer',
};

export function Composer() {
  const draft = useChat((s) => s.draft);
  const sent = useChat((s) => s.pictures);
  const uploading = useChat((s) => s.uploading);
  const working = useChat((s) => !!s.live);
  const focus = useChat((s) => s.focus);
  const problem = useChat((s) => s.problem);
  const stage = useStage();
  const about = working && stage !== 'edit' ? 'You can write when the agents are done or stopped' : PLACEHOLDER[stage] ?? 'Ask for a change';
  const field = useRef<HTMLTextAreaElement>(null);
  const seen = useRef(0);
  useEffect(() => {
    if (!focus || focus === seen.current) return;
    seen.current = focus;
    const el = field.current;
    // The menu that asked for it gives the keyboard away when it closes.
    const t = setTimeout(() => { el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 60);
    return () => clearTimeout(t);
  }, [focus]);
  return (
    <form
      className="flex flex-col gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDrop={(e) => { const files = pictures(e.dataTransfer.files); if (files.length) { e.preventDefault(); void addPictures(files); } }}
    >
      {problem ? <p role="alert" className="text-xs text-destructive">{problem}</p> : null}
      {stage === 'start' ? <StartOptions /> : stage === 'edit' ? <AboutLine /> : null}
      {sent.length || uploading ? (
        <ul aria-label="Pictures of this message" className="flex flex-wrap gap-2">
          {sent.map((p) => <li key={p.id} className="relative"><Picture id={p.id} name={p.name} /><button type="button" aria-label={`Remove ${p.name}`} onClick={() => removePicture(p.id)} className="absolute -top-1.5 -right-1.5 rounded-full border border-border bg-background p-0.5"><X className="size-3" /></button></li>)}
          {uploading ? <li className="flex size-12 items-center justify-center rounded-md border border-dashed"><LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-label="Uploading" /></li> : null}
        </ul>
      ) : null}
      <Textarea
        ref={field} aria-label="Message" placeholder={about} value={draft} rows={stage === 'start' ? 4 : 2} maxLength={stage === 'start' ? MESSAGE_MAX : 4000} className="max-h-40"
        onChange={(e) => useChat.setState({ draft: e.target.value })}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
        onPaste={(e) => { const files = pictures(e.clipboardData.files); if (files.length) { e.preventDefault(); void addPictures(files); } }}
      />
      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" size="icon" aria-label="Add a picture" title="Send a picture with your message" onClick={() => void chooseFile().then((f) => { if (f) void addPictures([f]); })}><ImagePlus /></Button>
        {working ? <Button type="button" variant="secondary" size="icon" aria-label="Stop" title="Stop the agents" onClick={() => void stopWork()}><Square className="fill-current" /></Button>
          : <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || uploading > 0}><ArrowUp /></Button>}
      </div>
    </form>
  );
}

export function Picture({ id, name }: { id: string; name: string }) {
  const url = useCarousel((s) => (s.loaded?.assets[id] ? s.loaded.ctx.assetUrl(id) : null));
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={name} title={name} className="size-12 rounded-md border border-border object-cover" /> : <span className="text-xs text-muted-foreground">{name}</span>;
}

/** What the message is about: the open slide, or what is selected on it. */
function AboutLine() {
  const chosen = useCarousel((s) => s.chosen);
  const no = useCarousel((s) => (s.view?.design.pages.findIndex((p) => p.id === s.pageId) ?? -1) + 1);
  const out = useChat((s) => s.notAbout);
  const parts = chosen.length > 0 && out !== chosen.join();
  if (!no) return null;
  return (
    <p data-about className="flex items-center gap-1 text-xs text-muted-foreground">
      <span className="min-w-0 truncate">About: {parts ? <span className="font-medium text-foreground">{nameAll(chosen)}</span> : null}{parts ? ' on slide ' : 'slide '}{no}</span>
      {parts ? <button type="button" aria-label="Not about this part" title="Not about this part" onClick={leaveOut} className="rounded p-0.5 hover:bg-muted hover:text-foreground"><X className="size-3" /></button> : null}
    </p>
  );
}
