'use client';

import { Check, Copy, Download, FileArchive, FileText, Images, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { ExportFormat } from '@/lib/carousel/api';
import { acceptTexts, askAboutText, closeExport, copyText, exportAs, fileName, openExport, openTexts, savePost, showOnSlide, useExport, writePost } from '@/lib/carousel/export';
import { openProblems, useReading } from '@/lib/carousel/reading';
import { useCarousel } from '@/lib/carousel/store';
import { useUi } from '@/lib/carousel/ui';
import { cn } from '@/lib/utils';
import { Title } from './fields';

const FORMATS: { format: ExportFormat; name: string; about: string; Icon: typeof FileText }[] = [
  { format: 'pdf', name: 'PDF', about: 'One file for LinkedIn', Icon: FileText },
  { format: 'zip', name: 'ZIP', about: 'All pictures and texts, for Instagram', Icon: FileArchive },
  { format: 'png', name: 'PNG', about: 'Pictures, slide by slide', Icon: Images },
];

export const ExportButton = () => <Button size="sm" className="mx-1" onClick={() => void openExport()}><Download /> Export</Button>;

export function ExportDialog() {
  const open = useUi((s) => s.export);
  return (
    <Dialog open={open} onOpenChange={(on) => { if (!on) void closeExport(); }}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Export</DialogTitle></DialogHeader>
        <DialogBody>{open ? <div className="grid gap-8 md:grid-cols-2"><Files /><Words /></div> : null}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function Files() {
  const { busy, done, stop, error } = useExport();
  const reading = useReading();
  const name = useCarousel((s) => s.view!.meta.name);
  const head = useCarousel((s) => s.view!.meta.head);
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const working = busy === 'pdf' || busy === 'zip' || busy === 'png';
  const warnings = openProblems(reading).length;
  const label = FORMATS.find((f) => f.format === format)!.name;
  const ready = done?.format === format && done.version === head ? done : null;
  return (
    <section className="min-w-0 space-y-4">
      <div role="radiogroup" aria-label="File" className="space-y-2">
        {FORMATS.map((f) => (
          <button key={f.format} type="button" role="radio" aria-checked={format === f.format} disabled={working} onClick={() => setFormat(f.format)} className={cn('flex w-full items-center gap-3 rounded-xl border p-3 text-left', format === f.format ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50')}>
            <f.Icon className="size-5 shrink-0 text-muted-foreground" /><span><span className="block text-sm font-medium">{f.name}</span><span className="block text-xs text-muted-foreground">{f.about}</span></span>
          </button>
        ))}
      </div>
      {warnings ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><TriangleAlert className="size-4 shrink-0 text-amber-600" /><span className="flex-1">{warnings === 1 ? 'One thing on the slides needs a look.' : `${warnings} things on the slides need a look.`}</span><button type="button" className="font-medium text-foreground underline" onClick={() => { void closeExport(); useUi.setState({ toCheck: true }); }}>Look at {warnings === 1 ? 'it' : 'them'}</button></p>
      ) : null}
      <Button className="w-full" disabled={!!busy} onClick={() => void exportAs(format)}>{working ? <LoaderCircle className="animate-spin" /> : <Download />}{working ? `Checking the words and making the ${label}` : format === 'png' ? 'Make the pictures' : `Download ${label}`}</Button>
      <div aria-live="polite" className="space-y-3">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Stopped />
        {ready && !stop ? (
          <>
            <p className="flex items-center gap-2 text-sm"><Check className="size-4 text-primary" />{ready.format === 'png' ? 'Click a picture to download it.' : 'It is in your downloads.'}{ready.format !== 'png' ? <span className="text-xs text-muted-foreground">{(ready.files[0]!.bytes / 1024 / 1024).toFixed(1)} MB</span> : null}</p>
            {ready.format === 'png' ? (
              <div className="grid grid-cols-4 gap-2">{ready.files.map((f, i) => (
                <a key={f.url} href={f.url} download={fileName(name, 'png', i + 1)} aria-label={`Download slide ${i + 1}`} className="overflow-hidden rounded-lg border border-border hover:border-primary">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={`Slide ${i + 1}`} className="aspect-[4/5] w-full object-cover" />
                </a>
              ))}</div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

/** What has to be decided first: the facts do not support some words, or a name of the template is left. */
function Stopped() {
  const { stop, busy } = useExport();
  const pages = useCarousel((s) => s.view!.design.pages);
  if (!stop) return null;
  const no = (pageId: string) => pages.findIndex((p) => p.id === pageId) + 1;
  if (stop.error === 'foreign_name') {
    return (
      <div className="space-y-2 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-xs">
        <p className="text-sm font-medium">A name from the template is still on your slides</p>
        <ul className="space-y-1">{stop.parts.map((t) => <li key={t.partId}><button type="button" className="text-left hover:underline" onClick={() => showOnSlide(t)}>Slide {no(t.pageId)}: “{t.text}”</button></li>)}</ul>
        <p className="text-muted-foreground">Click one to change it.</p>
      </div>
    );
  }
  const open = openTexts(stop);
  if (!open.length) return <p className="flex items-center gap-2 text-sm"><Check className="size-4 text-primary" />All words are settled. You can export now.</p>;
  const unread = open.every((t) => t.by === 'none');
  return (
    <div data-claims={open.length} className="space-y-2 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-xs">
      <p className="text-sm font-medium">{unread ? 'The words could not be checked just now' : open.length === 1 ? 'One text says more than the facts show' : `${open.length} texts say more than the facts show`}</p>
      <p className="text-muted-foreground">{unread ? 'Try again, or read them yourself and answer for them.' : 'Change them, or say that they are right.'}</p>
      <ul className="max-h-72 divide-y divide-border overflow-y-auto">
        {open.map((t) => (
          <li key={t.partId} className="space-y-1.5 py-2">
            <button type="button" className="block text-left font-medium hover:underline" title="Show it on the slide" onClick={() => showOnSlide(t)}>Slide {no(t.pageId)}: “{t.text}”</button>
            {unread ? null : <p className="text-muted-foreground">{t.reason}{t.suggestion ? <span className="block">{t.suggestion}</span> : null}</p>}
            <span className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => void acceptTexts([t.partId])}>It is right</Button>
              {unread ? null : <Button size="sm" variant="ghost" title="The agents cost a little" onClick={() => askAboutText(t)}>Fix in chat</Button>}
            </span>
          </li>
        ))}
      </ul>
      {open.length > 1 ? <Button size="sm" variant="secondary" className="w-full" disabled={!!busy} onClick={() => void acceptTexts(open.map((t) => t.partId))}>All {open.length} are right</Button> : null}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return <Button size="sm" variant="ghost" aria-label={label} disabled={!text.trim()} onClick={() => void copyText(text).then((ok) => { if (!ok) return; setDone(true); setTimeout(() => setDone(false), 1500); })}>{done ? <Check /> : <Copy />}{done ? 'Copied' : 'Copy'}</Button>;
}

function Words() {
  const { post, draft, error } = useExport();
  if (!post) return error ? <section /> : <section className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Loading" /></section>;
  const text = draft ?? post.text;
  const long = text.trim().length > post.max;
  const all = post.altTexts.map((a) => a.text).join('\n\n');
  return (
    <section className="min-w-0 space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between"><Title>Text of the post</Title><CopyButton text={text} label="Copy the text of the post" /></div>
        <Textarea aria-label="Text of the post" aria-invalid={long} placeholder="What stands above the slides in the feed" value={text} onChange={(e) => writePost(e.target.value)} onBlur={() => void savePost()} className="max-h-72 min-h-32" />
        <p className={cn('text-right text-xs tabular-nums', long ? 'text-destructive' : 'text-muted-foreground')}>{text.trim().length} of {post.max}{long ? ': too long to be saved' : ''}</p>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between"><Title>Picture descriptions</Title><CopyButton text={all} label="Copy all descriptions" /></div>
        <p className="text-xs text-muted-foreground">For people who cannot see the slides. They follow the words on them.</p>
        <ol className="max-h-64 space-y-2 overflow-y-auto">{post.altTexts.map((a, i) => <li key={a.pageId} className="flex items-start gap-2 rounded-lg border border-border p-2 text-xs"><span className="min-w-0 flex-1">{a.text}</span><CopyButton text={a.text} label={`Copy the description of slide ${i + 1}`} /></li>)}</ol>
      </div>
    </section>
  );
}
