'use client';

import type { RenderCtx } from '@vb/renderer';
import type { GalleryTemplate, SlideChoices } from '@vb/schema';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, type ProjectInfo, type TemplateDraft } from '@/lib/carousel/api';
import { useChat } from '@/lib/carousel/chat/chat';
import { NEW_NAME, setStart } from '@/lib/carousel/start';
import { useCarousel } from '@/lib/carousel/store';
import { looseCtx } from '@/lib/carousel/templates';
import { Way } from '../template-dialog';
import { SlidePicture, TemplateGallery, TemplatePage } from '../template-gallery';
import { ReviewFooter, TemplateReview } from '../template-review';

/** A new carousel: the idea goes into the chat; here are the templates to begin from, and the last carousels. */

type Drafted = TemplateDraft & { ctx: RenderCtx; /** The words it was made from. */ text: string };
const RECENT = 5;

export function StartView() {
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
  // The place opened for this one stays unused, and the next new carousel begins there.
  const make = (t: GalleryTemplate, input: { text?: string; choices?: SlideChoices }) => work(async () => { router.push(`/c/${(await api.startFromTemplate(t.slug, input)).id}`); });
  const leave = (to: () => void) => { turn.current++; setBusy(false); setError(null); to(); };
  const withAgents = (t: GalleryTemplate) => leave(() => { setStart({ template: { slug: t.slug, name: t.name } }); setTemplate(null); useChat.setState((s) => ({ focus: s.focus + 1 })); });

  if (template && draft) {
    return (
      <section aria-label="New carousel" className="flex min-h-0 flex-1 flex-col bg-card">
        <h2 className="border-b border-border px-6 py-4 text-sm font-semibold">{template.name} with your words</h2>
        <div className="min-h-0 flex-1 overflow-y-auto p-6"><TemplateReview after={draft.design} ctx={draft.ctx} slides={draft.slides} choices={choices} onChoices={(next) => void look(template, next)} busy={busy} /></div>
        <ReviewFooter busy={busy} error={error}>
          <Button variant="ghost" onClick={() => leave(() => setDraft(null))}><ArrowLeft /> Change the words</Button>
          <Button disabled={busy} onClick={() => void make(template, { text: draft.text, choices })}>Make this carousel</Button>
        </ReviewFooter>
      </section>
    );
  }
  return (
    <section aria-label="New carousel" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-10 px-6 py-8">
        {template ? (
          <TemplatePage template={template} onBack={() => leave(() => setTemplate(null))}>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <div className="grid gap-3 lg:grid-cols-3">
              <Way name="Let the agents make it" about="You write an idea or paste notes in the chat. The agents write the words and draw the slides in the style of this template."><Button disabled={busy} onClick={() => withAgents(template)}>Use this template</Button></Way>
              <Way name="Start with my own text" about="One paragraph for each slide, with an empty line between them. Its first line or short first sentence is the title.">
                <textarea aria-label="Your text" rows={7} maxLength={12000} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm" />
                <Button variant="secondary" disabled={busy || !text.trim()} onClick={() => void look(template, {})}>{busy ? <LoaderCircle className="animate-spin" /> : null} See the slides</Button>
              </Way>
              <Way name="Start with sample words" about="You get the slides below and replace the words on them."><Button variant="secondary" disabled={busy} onClick={() => void make(template, {})}>Start with it</Button></Way>
            </div>
          </TemplatePage>
        ) : (
          <>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold">What should it be about?</h1>
              <p className="max-w-prose text-sm text-muted-foreground">Write an idea, paste your notes or a link in the chat, and the agents make the carousel with you. Or begin with a template.</p>
            </div>
            <Recent />
            <div className="space-y-4"><h2 className="text-sm font-semibold">Templates</h2><TemplateGallery onOpen={setTemplate} /></div>
          </>
        )}
      </div>
    </section>
  );
}

function Recent() {
  const here = useCarousel((s) => s.loaded?.projectId);
  const [list, setList] = useState<ProjectInfo[]>([]);
  useEffect(() => { void api.listProjects().then(setList).catch(() => {}); }, []);
  const shown = list.filter((p) => p.id !== here && p.name !== NEW_NAME && p.cover).slice(0, RECENT);
  return shown.length ? (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold">Your last carousels</h2>
      <ul className="grid grid-cols-3 gap-4 md:grid-cols-5">
        {shown.map((p) => <li key={p.id}><Link href={`/c/${p.id}`} className="block space-y-1.5"><SlidePicture src={p.cover!} alt="" className="rounded-lg border border-border transition-shadow hover:shadow-lg" /><span className="block truncate text-xs">{p.name}</span></Link></li>)}
      </ul>
    </div>
  ) : null;
}
