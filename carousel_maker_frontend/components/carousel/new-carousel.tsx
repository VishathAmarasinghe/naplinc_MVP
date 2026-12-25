'use client';

import type { RenderCtx } from '@vb/renderer';
import type { GalleryTemplate, SlideChoices } from '@vb/schema';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, type TemplateDraft } from '@/lib/carousel/api';
import { looseCtx } from '@/lib/carousel/templates';
import { Way } from './template-dialog';
import { TemplateGallery, TemplatePage } from './template-gallery';
import { ReviewFooter, TemplateReview } from './template-review';

/** A new carousel from a template: with its sample words, or with pasted ones, which are looked at first. */
export function NewCarousel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="h-[90vh] w-[min(calc(100vw-2rem),1040px)]">{open ? <Inside /> : null}</DialogContent>
    </Dialog>
  );
}

type Drafted = TemplateDraft & { ctx: RenderCtx; /** The words it was made from. */ text: string };

function Inside() {
  const router = useRouter();
  const [template, setTemplate] = useState<GalleryTemplate | null>(null);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Drafted | null>(null);
  const [choices, setChoices] = useState<SlideChoices>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);

  const work = async (fn: (current: () => boolean) => Promise<void>) => {
    const mine = ++turn.current;
    setBusy(true);
    setError(null);
    try { await fn(() => mine === turn.current); } catch (e) { if (mine === turn.current) setError(e instanceof Error ? e.message : String(e)); } finally { if (mine === turn.current) setBusy(false); }
  };
  const look = (t: GalleryTemplate, next: SlideChoices) => work(async (current) => {
    const made = await api.templateDraft(t.slug, text, next);
    const ctx = await looseCtx(made.design);
    if (current()) { setDraft({ ...made, ctx, text }); setChoices(next); }
  });
  const make = (t: GalleryTemplate, input: { text?: string; choices?: SlideChoices }) => work(async () => { router.push(`/c/${(await api.startFromTemplate(t.slug, input)).id}`); });
  const leave = (to: () => void) => { turn.current++; setBusy(false); setError(null); to(); };

  if (template && draft) {
    return (
      <>
        <DialogHeader><DialogTitle>{template.name} with your words</DialogTitle></DialogHeader>
        <DialogBody><TemplateReview after={draft.design} ctx={draft.ctx} slides={draft.slides} choices={choices} onChoices={(next) => void look(template, next)} busy={busy} /></DialogBody>
        <ReviewFooter busy={busy} error={error}>
          <Button variant="ghost" onClick={() => leave(() => setDraft(null))}><ArrowLeft /> Change the words</Button>
          <Button disabled={busy} onClick={() => void make(template, { text: draft.text, choices })}>Make this carousel</Button>
        </ReviewFooter>
      </>
    );
  }
  return (
    <>
      <DialogHeader><DialogTitle>New carousel</DialogTitle></DialogHeader>
      <DialogBody>
        {template ? (
          <TemplatePage template={template} onBack={() => leave(() => setTemplate(null))}>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <Way name="Start with my own text" about="One paragraph for each slide, with an empty line between them. Its first line or short first sentence is the title.">
                <textarea aria-label="Your text" rows={7} maxLength={12000} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm" />
                <Button disabled={busy || !text.trim()} onClick={() => void look(template, {})}>{busy ? <LoaderCircle className="animate-spin" /> : null} See the slides</Button>
              </Way>
              <Way name="Start with sample words" about="You get the slides below and replace the words on them."><Button variant="secondary" disabled={busy} onClick={() => void make(template, {})}>Start with it</Button></Way>
            </div>
          </TemplatePage>
        ) : <TemplateGallery onOpen={setTemplate} />}
      </DialogBody>
    </>
  );
}
