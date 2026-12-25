'use client';

import { addEmoji, addIcon, addPicture, addShape, type ShapeKind, type TextKind } from '@vb/hands';
import { cornersOf, linesOf } from '@vb/ops';
import { Circle, ImagePlus, LoaderCircle, Minus, MoveRight, Square, Squircle } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { addTextToType, chooseFile, uploadPicture } from '@/lib/carousel/add';
import { useCarousel } from '@/lib/carousel/store';
import { change, looks, preview } from '@/lib/carousel/whole';
import { Slide, Title } from './fields';
import { IconSearch } from './icon-search';
import { Decorations } from './look-panels';
import { ScopeChoice } from './scope-choice';

const TEXTS: [TextKind, string, string][] = [['title', 'Add a title', 'text-xl font-bold'], ['subtitle', 'Add a subtitle', 'text-base font-semibold'], ['body', 'Add body text', 'text-sm']];
const SHAPES: [ShapeKind, string, typeof Square][] = [['box', 'Box', Square], ['rounded', 'Box with round corners', Squircle], ['circle', 'Circle', Circle], ['line', 'Line', Minus], ['arrow', 'Arrow', MoveRight]];

const EMOJI = [...'😀😍🤔🎉🔥✨💡🚀✅❌⚠️📌📈📉💰🎯👉👇👏💪❤️⭐🧠🛠️'.matchAll(/\p{Extended_Pictographic}\uFE0F?/gu)].map((m) => m[0]);

/** New parts for the open slide, in the look of this carousel. The panel stays, because whoever adds one often adds another. */
export function ElementsPanel() {
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <Title>Text</Title>
        {TEXTS.map(([kind, name, look]) => <button key={kind} type="button" onClick={() => addTextToType(kind)} className={`w-full rounded-lg border border-border px-3 py-2 text-left hover:border-primary/50 hover:text-primary ${look}`}>{name}</button>)}
      </section>
      <section className="space-y-2">
        <Title>Shapes</Title>
        <div className="grid grid-cols-5 gap-2">
          {SHAPES.map(([kind, name, Icon]) => <button key={kind} type="button" title={name} aria-label={name} onClick={() => addShape(kind)} className="flex aspect-square items-center justify-center rounded-lg border border-border hover:border-primary/50 hover:text-primary"><Icon className="size-5" /></button>)}
        </div>
      </section>
      <section className="space-y-2">
        <Title>Decorations</Title>
        <ScopeChoice />
        <Decorations />
      </section>
      <Everywhere />
      <section className="space-y-2">
        <Title>Icons</Title>
        <IconSearch onPick={(name) => void addIcon(name)} />
      </section>
      <section className="space-y-2">
        <Title>Emoji</Title>
        <div className="grid grid-cols-8 gap-1">{EMOJI.map((e) => <button key={e} type="button" aria-label={`Add ${e}`} onClick={() => addEmoji(e)} className="flex aspect-square items-center justify-center rounded-md text-lg hover:bg-muted">{e}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); const field = new FormData(e.currentTarget).get('emoji'); if (typeof field === 'string' && field.trim()) addEmoji(field.trim()); e.currentTarget.reset(); }}>
          <Input name="emoji" aria-label="Any other emoji" placeholder="Any other emoji, then Enter" maxLength={16} className="h-8" />
        </form>
      </section>
    </div>
  );
}

/** The corners and lines of the whole carousel. The slide shows the value while it is chosen; letting go takes it for all slides. */
function Everywhere() {
  const design = useCarousel((s) => s.view!.design);
  const [corner, line] = [cornersOf(design), linesOf(design)];
  if (corner === null && line === null) return null;
  return (
    <section className="space-y-3">
      <Title>Boxes and lines on all slides</Title>
      {corner !== null ? <OnRelease key={`c${corner}`} label="Round corners of all boxes" min={1} max={64} now={corner} make={looks.corners} done="Corners on all slides" /> : null}
      {line !== null ? <OnRelease key={`l${line}`} label="Thickness of all lines" min={1} max={16} now={line} make={looks.lines} done="Lines on all slides" /> : null}
    </section>
  );
}
function OnRelease({ label, min, max, now, make, done }: { label: string; min: number; max: number; now: number; make: (to: number) => ReturnType<typeof looks.corners>; done: string }) {
  const [v, setV] = useState(now);
  const take = () => { if (v !== now) change(make(v), done); };
  return <div onPointerUp={take} onKeyUp={take} onBlur={take}><Slide label={label} min={min} max={max} value={v} show={String(v)} onChange={(x) => { setV(x); preview(make(x)); }} /></div>;
}

export function PicturesPanel() {
  const loaded = useCarousel((s) => s.loaded);
  const [busy, setBusy] = useState(false);
  if (!loaded) return null;
  const pictures = Object.values(loaded.assets).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const upload = async () => {
    const file = await chooseFile();
    if (!file) return;
    setBusy(true);
    const asset = await uploadPicture(file);
    setBusy(false);
    if (asset) addPicture(asset);
  };
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void upload()} className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary disabled:opacity-60">
        {busy ? <LoaderCircle className="size-6 animate-spin" /> : <ImagePlus className="size-6" strokeWidth={1.5} />}Upload a picture or SVG drawing
      </button>
      {pictures.length ? (
        <div className="grid grid-cols-2 gap-2">
          {pictures.map((a) => (
            <button key={a.id} type="button" title={a.alt ?? 'Picture'} aria-label={`Add picture ${a.alt ?? ''}`.trim()} onClick={() => addPicture(a)} className="aspect-square overflow-hidden rounded-lg border border-border hover:border-primary">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={loaded.ctx.assetUrl(a.id)} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      ) : <p className="text-xs text-muted-foreground">Nothing uploaded yet. You can also drop a picture on the slide.</p>}
    </>
  );
}
