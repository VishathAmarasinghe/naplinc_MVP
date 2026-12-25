'use client';

import { LoaderCircle } from 'lucide-react';
import { useChat } from '@/lib/carousel/chat/chat';
import { picturesOf } from '@/lib/carousel/stage';
import { SlideShot } from './looks-view';
import { StepHead } from './making';

/** The slides as they come. They are only looked at: the designers are still at work on them. */
export function DrawingView() {
  const run = useChat((s) => s.run ?? s.stopped);
  const turn = useChat((s) => s.live?.entry.turn ?? null);
  const drawing = run?.drawing;
  if (!drawing) return null;
  const pictures = { ...drawing.pictures, ...picturesOf(turn, drawing.conceptId) };
  const there = drawing.slides.filter((s) => pictures[s.id]).length;
  const checking = !!turn?.lanes[`${drawing.conceptId}/review`];
  return (
    <section aria-label="The slides so far" className="flex min-h-0 flex-1 flex-col">
      <StepHead title={turn ? (checking ? 'The designer looks at all slides together' : 'The slides are being drawn') : 'This work was broken off'}
        about={`${there} of ${drawing.slides.length} slides are there. ${turn ? 'You can change everything when they are finished.' : 'What was finished is saved. “Go on” in the chat takes it up from there.'}`}>
        {turn ? <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-hidden /> : null}
      </StepHead>
      <ol className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-6 py-6 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
        {drawing.slides.map((s, i) => {
          const working = Object.entries(turn?.lanes ?? {}).some(([k, l]) => k === `${drawing.conceptId}/${s.id}` && !l.done);
          return (
            <li key={s.id} data-drawn={pictures[s.id] ? '' : undefined} className="space-y-1.5">
              <div className="relative">
                <SlideShot src={pictures[s.id]} alt={`Slide ${i + 1}`} />
                {working ? <LoaderCircle className="absolute top-2 right-2 size-4 animate-spin text-muted-foreground" aria-label="Being drawn" /> : null}
              </div>
              <p className="line-clamp-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">{i + 1}</span> {s.title}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
