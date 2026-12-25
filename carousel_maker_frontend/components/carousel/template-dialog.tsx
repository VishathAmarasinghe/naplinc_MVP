'use client';

import type { GalleryTemplate, SlideChoices } from '@vb/schema';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { askInChat } from '@/lib/carousel/chat/chat';
import { useCarousel } from '@/lib/carousel/store';
import { askPlan, loadTemplates, takeLook, takePlan, useTemplates } from '@/lib/carousel/templates';
import { useUi } from '@/lib/carousel/ui';
import { TemplateGallery, TemplatePage, Wait } from './template-gallery';
import { ReviewFooter, TemplateReview } from './template-review';

const WIDE = 'h-[90vh] w-[min(calc(100vw-2rem),1040px)]';

/** The gallery over the open carousel: only the look of a template, or its slides with the user's words in them. */
export function TemplateDialog() {
  const open = useUi((s) => s.templates);
  return (
    <Dialog open={!!open} onOpenChange={(on) => { if (!on) useUi.setState({ templates: null }); }}>
      <DialogContent aria-describedby={undefined} className={WIDE}>{open ? <Inside slug={open.slug} now={!!open.review} /> : null}</DialogContent>
    </Dialog>
  );
}

function Inside({ slug, now }: { slug: string | null; now: boolean }) {
  const [at, setAt] = useState(slug);
  const [review, setReview] = useState(now);
  const template = useTemplates((s) => s.list?.find((t) => t.slug === at));
  // Opened from the chat: the gallery may not have been loaded yet.
  useEffect(() => { void loadTemplates(); }, []);
  const close = () => useUi.setState({ templates: null });
  if (template && review) return <Review key={template.slug} template={template} onBack={() => setReview(false)} onDone={close} />;
  return (
    <>
      <DialogHeader><DialogTitle>Templates</DialogTitle></DialogHeader>
      <DialogBody>
        {template ? (
          <TemplatePage template={template} onBack={() => setAt(null)}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Way name="Take its slides too" about="Your words go into its layouts. You see every slide before anything changes."><Button onClick={() => setReview(true)}>See it with my words</Button></Way>
              <Way name="Take only its look" about="Colours, fonts, background and decoration. Your slides stay as they are."><Button variant="secondary" onClick={() => { close(); void takeLook(template); }}>Take the look</Button></Way>
            </div>
          </TemplatePage>
        ) : <TemplateGallery onOpen={(t) => setAt(t.slug)} />}
      </DialogBody>
    </>
  );
}

export function Way({ name, about, children }: { name: string; about: string; children: React.ReactNode }) {
  return <div className="flex flex-col items-start gap-2 rounded-xl border border-border p-4"><p className="text-sm font-medium">{name}</p><p className="flex-1 text-xs text-muted-foreground">{about}</p>{children}</div>;
}

function Review({ template, onBack, onDone }: { template: GalleryTemplate; onBack: () => void; onDone: () => void }) {
  const ctx = useCarousel((s) => s.loaded?.ctx);
  const [found, setFound] = useState<Awaited<ReturnType<typeof askPlan>> | null>(null);
  const [choices, setChoices] = useState<SlideChoices>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the answer to the last question counts.
  const turn = useRef(0);
  const ask = async (next: SlideChoices) => {
    const mine = ++turn.current;
    try {
      const answer = await askPlan(template, 'slides', next);
      if (mine === turn.current) { setFound(answer); setChoices(next); setError(null); }
    } catch (e) { if (mine === turn.current) setError(e instanceof Error ? e.message : String(e)); } finally { if (mine === turn.current) setBusy(false); }
  };
  useEffect(() => {
    // The plan is worked out by the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void ask({});
    const turns = turn;
    return () => { turns.current++; };
    // Once for this template: the choices ask for themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const again = (next: SlideChoices) => { setBusy(true); void ask(next); };
  const own = found?.plan.slides.filter((s) => !s.layout).length ?? 0;
  return (
    <>
      <DialogHeader><DialogTitle>{template.name} with your words</DialogTitle>{own ? <p className="text-xs text-muted-foreground">{own === 1 ? 'One slide keeps' : `${own} slides keep`} the layout {own === 1 ? 'it has' : 'they have'} and take{own === 1 ? 's' : ''} only the look.</p> : null}</DialogHeader>
      <DialogBody>{found && ctx ? <TemplateReview before={found.before} after={found.after} ctx={ctx} slides={found.plan.slides} choices={choices} onChoices={again} busy={busy} onShorten={(text, slide) => { onDone(); askInChat(`Shorten these words on slide ${slide}, so that they fit the slides of the template “${template.name}”: “${text}”`); }} /> : error ? null : <Wait>Putting your words into the slides</Wait>}</DialogBody>
      <ReviewFooter busy={busy && !!found} error={error}>
        <Button variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
        {error ? <Button variant="secondary" onClick={() => again(choices)}>Try again</Button> : null}
        <Button disabled={busy || !found || !!error} onClick={() => { if (found && takePlan(template, found)) onDone(); else again(choices); }}>Use these slides</Button>
      </ReviewFooter>
    </>
  );
}
