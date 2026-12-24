'use client';

import { Circle, ImagePlus, LoaderCircle, Minus, MoveRight, Square, Squircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { addEmoji, addIcon, addPicture, addShape, addText, chooseFile, uploadPicture, type ShapeKind, type TextKind } from '@/lib/carousel/add';
import { useCarousel } from '@/lib/carousel/store';
import { Title } from './fields';
import { IconSearch } from './icon-search';

const TEXTS: [TextKind, string, string][] = [['title', 'Add a title', 'text-xl font-bold'], ['subtitle', 'Add a subtitle', 'text-base font-semibold'], ['body', 'Add body text', 'text-sm']];
const SHAPES: [ShapeKind, string, typeof Square][] = [['box', 'Box', Square], ['rounded', 'Box with round corners', Squircle], ['circle', 'Circle', Circle], ['line', 'Line', Minus], ['arrow', 'Arrow', MoveRight]];

const EMOJI = [...'😀😍🤔🎉🔥✨💡🚀✅❌⚠️📌📈📉💰🎯👉👇👏💪❤️⭐🧠🛠️'.matchAll(/\p{Extended_Pictographic}\uFE0F?/gu)].map((m) => m[0]);

/** New parts for the open slide, in the look of this carousel. */
export function AddTab() {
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
    <div className="space-y-6">
      <section className="space-y-2">
        <Title>Text</Title>
        {TEXTS.map(([kind, name, look]) => <button key={kind} type="button" onClick={() => addText(kind)} className={`w-full rounded-lg border border-border px-3 py-2 text-left hover:border-primary/50 hover:text-primary ${look}`}>{name}</button>)}
      </section>
      <section className="space-y-2">
        <Title>Shapes</Title>
        <div className="grid grid-cols-5 gap-2">
          {SHAPES.map(([kind, name, Icon]) => <button key={kind} type="button" title={name} aria-label={name} onClick={() => addShape(kind)} className="flex aspect-square items-center justify-center rounded-lg border border-border hover:border-primary/50 hover:text-primary"><Icon className="size-5" /></button>)}
        </div>
      </section>
      <section className="space-y-2">
        <Title>Pictures</Title>
        <Button variant="secondary" size="sm" className="w-full" disabled={busy} onClick={() => void upload()}>{busy ? <LoaderCircle className="animate-spin" /> : <ImagePlus />} Upload a picture or SVG drawing</Button>
        {pictures.length ? (
          <div className="grid grid-cols-3 gap-2">
            {pictures.map((a) => (
              <button key={a.id} type="button" title={a.alt ?? 'Picture'} aria-label={`Add picture ${a.alt ?? ''}`.trim()} onClick={() => addPicture(a)} className="aspect-square overflow-hidden rounded-lg border border-border hover:border-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={loaded.ctx.assetUrl(a.id)} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            ))}
          </div>
        ) : null}
      </section>
      <section className="space-y-2">
        <Title>Emoji</Title>
        <div className="grid grid-cols-8 gap-1">{EMOJI.map((e) => <button key={e} type="button" aria-label={`Add ${e}`} onClick={() => addEmoji(e)} className="flex aspect-square items-center justify-center rounded-md text-lg hover:bg-muted">{e}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); const field = new FormData(e.currentTarget).get('emoji'); if (typeof field === 'string' && field.trim()) addEmoji(field.trim()); e.currentTarget.reset(); }}>
          <Input name="emoji" aria-label="Any other emoji" placeholder="Any other emoji, then Enter" maxLength={16} className="h-8" />
        </form>
      </section>
      <section className="space-y-2">
        <Title>Icons</Title>
        <IconSearch onPick={(name) => void addIcon(name)} />
      </section>
    </div>
  );
}
