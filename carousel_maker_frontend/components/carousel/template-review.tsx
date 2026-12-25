'use client';

import { renderPage, type RenderCtx } from '@vb/renderer';
import { CANVAS, OWN_LAYOUT, type Design, type SlideChoice, type SlideChoices, type TemplateSlidePlan, type TemplateText } from '@vb/schema';
import { LoaderCircle, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const WIDTH = 216;

/** A slide as it is or would be. Nothing in it can be clicked. */
export function StillSlide({ design, pageId, ctx, title }: { design: Design; pageId: string; ctx: RenderCtx; title: string }) {
  const html = useMemo(() => renderPage(design, pageId, ctx), [design, pageId, ctx]);
  const scale = WIDTH / CANVAS.w;
  return (
    <div className="relative shrink-0 overflow-hidden rounded-lg border border-border" style={{ width: WIDTH, height: CANVAS.h * scale }}>
      <iframe title={title} sandbox="allow-same-origin" srcDoc={html} tabIndex={-1} className="pointer-events-none block origin-top-left border-0" style={{ width: CANVAS.w, height: CANVAS.h, transform: `scale(${scale})` }} />
    </div>
  );
}

const SAID: Record<TemplateText['state'], string> = { smaller: 'Longer than its place, so it is smaller', extra: 'This layout has no place for it, so it stands below the other words', out: 'Left out' };

type Props = {
  /** Without it the slides are new. */
  before?: Design; after: Design; ctx: RenderCtx; slides: TemplateSlidePlan[];
  choices: SlideChoices; onChoices: (next: SlideChoices) => void;
  /** Asks the agents for shorter words. Only for a carousel that exists. */
  onShorten?: (text: string, slide: number) => void;
  /** Worked out anew after a choice. */
  busy: boolean;
};
/** Every slide before it is accepted, with all that did not simply go into its place. */
export function TemplateReview({ before, after, ctx, slides, choices, onChoices, onShorten, busy }: Props) {
  const choose = (pageId: string, next: SlideChoice) => onChoices({ ...choices, [pageId]: { ...choices[pageId], ...next } });
  return (
    <ol aria-busy={busy} data-review className={cn('space-y-6 transition-opacity', busy && 'opacity-60')}>
      {slides.map((s, i) => {
        const out = choices[s.pageId]?.out ?? [];
        return (
          <li key={s.pageId} data-review-slide={s.pageId} data-layout={s.layout ?? OWN_LAYOUT} className="flex flex-wrap gap-4 border-b border-border pb-6 last:border-0">
            {before ? <StillSlide design={before} pageId={s.pageId} ctx={ctx} title={`Slide ${i + 1} now`} /> : null}
            <StillSlide design={after} pageId={s.pageId} ctx={ctx} title={`Slide ${i + 1} with the template`} />
            <div className="min-w-56 flex-1 space-y-3 text-sm">
              <label className="block space-y-1 text-xs text-muted-foreground">Layout of slide {i + 1}
                <select
                  value={s.layout ?? OWN_LAYOUT} disabled={busy} onChange={(e) => choose(s.pageId, { layout: e.target.value })}
                  className="block h-8 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                >
                  {before || !s.layout ? <option value={OWN_LAYOUT}>Its own layout</option> : null}
                  {s.layouts.map((l) => <option key={l.id} value={l.id}>{l.use}</option>)}
                </select>
              </label>
              {s.why ? <p className="text-xs text-muted-foreground">This slide keeps its own layout and takes only the look: {s.why}.</p> : null}
              {s.problems.length ? <ul className="space-y-1 rounded-lg border border-amber-500/50 bg-amber-500/10 p-2 text-xs">{s.problems.map((p) => <li key={p} className="flex gap-1.5"><TriangleAlert className="size-3.5 shrink-0 text-amber-600" />{p}</li>)}</ul> : null}
              {s.texts.length ? (
                <ul className="space-y-2">
                  {s.texts.map((t) => (
                    <li key={t.id} data-text-state={t.state} className="space-y-1 rounded-lg border border-border p-2">
                      <p className={cn('line-clamp-3', t.state === 'out' && 'text-muted-foreground line-through')}>{t.text}</p>
                      <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{t.picture && t.state === 'smaller' ? 'Smaller, to make room for the words' : SAID[t.state]}</span>
                        {onShorten && !t.picture ? <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={() => onShorten(t.text, i + 1)}>Shorten in chat</Button> : null}
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => choose(s.pageId, { out: t.state === 'out' ? out.filter((x) => x !== t.id) : [...out, t.id] })}>{t.state === 'out' ? 'Put it on the slide' : 'Leave it out'}</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              {s.notes.map((n) => <p key={n} className="text-xs text-muted-foreground">{n}</p>)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The row under the slides: what will happen, and doing it. */
export function ReviewFooter({ busy, error, children }: { busy: boolean; error: string | null; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-6 py-3">
      <p role="status" className={cn('flex items-center gap-2 text-xs text-muted-foreground', error && 'text-destructive')}>{busy ? <><LoaderCircle className="size-3.5 animate-spin" /> Placing the words</> : error}</p>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}
