'use client';

import { type Form, formNow, isBehind, pageNow, partsNow, putMyBrand, setForm, SHAPES, type Shown, shownOn, showOn, showSign, SIGN_NAME, signOn, SIGNS, tokensNow } from '@vb/hands';
import { BRAND_NAME_MAX, BRAND_WEBSITE_MAX, BrandWordsSchema, pageFonts, resolveFonts, type BrandPicture, type BrandWords, type OwnBrand } from '@vb/schema';
import { ImagePlus, LoaderCircle, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { chooseFile } from '@/lib/carousel/add';
import { api } from '@/lib/carousel/api';
import { loadBrand, runBrand, saveKit, setKitPicture, takeMyLook, useBrand } from '@/lib/carousel/brand';
import { notify, useCarousel } from '@/lib/carousel/store';
import { useUi } from '@/lib/carousel/ui';
import { cn } from '@/lib/utils';
import { Choice, Title } from './fields';

/** Who the user is, and where the slides say so. The brand is entered once; the open carousel follows it at once. */
export function BrandSection() {
  const { kit, failed, busy } = useBrand();
  useEffect(() => { void loadBrand(); }, []);
  if (failed && !kit) return <div className="flex items-center justify-between gap-2 text-xs">Your brand could not be loaded.<Button size="sm" variant="secondary" onClick={() => void loadBrand()}>Try again</Button></div>;
  if (!kit) return <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />;
  return <div data-brand aria-busy={busy} className="space-y-5"><Behind kit={kit} /><KitForm key={JSON.stringify(kit.words)} kit={kit} /><OnTheSlides kit={kit} /><MyLook kit={kit} /></div>;
}

function Behind({ kit }: { kit: OwnBrand }) {
  const design = useCarousel((s) => s.view!.design);
  const assets = useCarousel((s) => s.loaded!.assets);
  const busy = useBrand((s) => s.busy);
  const behind = useMemo(() => kit.revision > 0 && isBehind(kit, design, assets), [kit, design, assets]);
  if (!behind) return null;
  return (
    <div role="status" data-brand-behind className="space-y-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs">
      <p>This carousel shows another name or picture than your brand.</p>
      <Button size="sm" variant="secondary" className="w-full" disabled={busy} onClick={() => runBrand(() => putMyBrand(kit))}>Put my brand on it</Button>
    </div>
  );
}

const FIELDS = [
  { key: 'name', label: 'Your name', max: BRAND_NAME_MAX, hint: 'Ann Lee' }, { key: 'handle', label: 'Your handle', max: BRAND_NAME_MAX, hint: '@annlee' },
  { key: 'company', label: 'Company', max: BRAND_NAME_MAX, hint: 'Acme' }, { key: 'website', label: 'Website', max: BRAND_WEBSITE_MAX, hint: 'acme.com' },
] as const;

function KitForm({ kit }: { kit: OwnBrand }) {
  const [words, setWords] = useState<BrandWords>(kit.words);
  const busy = useBrand((s) => s.busy);
  const checked = BrandWordsSchema.safeParse(words);
  const wrong = (key: keyof BrandWords) => (checked.success ? undefined : checked.error.issues.find((i) => i.path[0] === key)?.message);
  const changed = FIELDS.some(({ key }) => words[key] !== kit.words[key]);
  const save = () => runBrand(async () => {
    if (!checked.success) return;
    const next = await saveKit({ words: checked.data, colors: kit.colors, fonts: kit.fonts });
    if (next) await putMyBrand(next, kit.words);
  });
  const picture = (which: BrandPicture, file: File | null) => runBrand(async () => { const next = await setKitPicture(which, file); if (next) await putMyBrand(next); });
  const field = ({ key, label, max, hint }: (typeof FIELDS)[number]) => {
    const problem = wrong(key);
    return (
      <label key={key} className="block space-y-1 text-xs"><span className="block">{label}</span>
        <Input value={words[key]} maxLength={max} placeholder={hint} aria-label={label} aria-invalid={!!problem} autoComplete="off" spellCheck={false} onChange={(e) => setWords({ ...words, [key]: e.target.value })} />
        {problem ? <span className="block text-destructive">{label} {problem}.</span> : null}
      </label>
    );
  };
  return (
    <form className="space-y-3" aria-label="Your brand" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="text-xs text-muted-foreground">Entered once, used in every new carousel.</p>
      <div className="flex items-center gap-3"><Picture which="photo" kit={kit} busy={busy} onFile={picture} /><div className="min-w-0 flex-1 space-y-2">{FIELDS.slice(0, 2).map(field)}</div></div>
      <div className="flex items-center gap-3"><Picture which="logo" kit={kit} busy={busy} onFile={picture} /><div className="min-w-0 flex-1 space-y-2">{FIELDS.slice(2).map(field)}</div></div>
      <Button type="submit" size="sm" className="w-full" disabled={busy || !changed || !checked.success}>{busy ? <LoaderCircle className="animate-spin" /> : null}Save and use here</Button>
    </form>
  );
}

function Picture({ which, kit, busy, onFile }: { which: BrandPicture; kit: OwnBrand; busy: boolean; onFile: (which: BrandPicture, file: File | null) => void }) {
  const now = kit[which];
  const name = which === 'photo' ? 'photo' : 'logo';
  return (
    <div className="relative size-16 shrink-0">
      <button
        type="button" disabled={busy} aria-label={now ? `Change your ${name}` : `Add your ${name}`} title={now ? `Change your ${name}` : `Add your ${name}`}
        onClick={() => void chooseFile().then((f) => { if (f) onFile(which, f); })}
        className={cn('flex size-16 items-center justify-center overflow-hidden border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-60', which === 'photo' ? 'rounded-full' : 'rounded-lg', now && 'border-solid')}
      >
        {/* A file of the backend; there is nothing for the image service to do. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {now ? <img src={api.brandPictureUrl(now.file)} alt="" className={cn('size-full', which === 'photo' ? 'object-cover' : 'object-contain p-1')} /> : <ImagePlus className="size-5" />}
      </button>
      {now ? <button type="button" disabled={busy} aria-label={`Remove your ${name}`} onClick={() => onFile(which, null)} className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full border border-border bg-card hover:border-primary"><X className="size-3" /></button> : null}
    </div>
  );
}

// ── What the slides show ─────────────────────────────────────────────────────────────────────────────────────────

const SHOWN = [{ value: 'person', name: 'You' }, { value: 'company', name: 'Company' }, { value: 'both', name: 'Both' }, { value: 'none', name: 'None' }] as const;
const FORMS = SHAPES.map((value) => ({ value, name: { plain: 'Plain', round: 'Round', soft: 'Soft', sharp: 'Sharp' }[value] }));
const FILLS = [{ value: 'filled', name: 'Filled' }, { value: 'outline', name: 'Outline' }] as const;

function OnTheSlides({ kit }: { kit: OwnBrand }) {
  const design = useCarousel((s) => s.view!.design);
  const signed = useCarousel((s) => s.loaded!.signed);
  const pageId = useCarousel((s) => s.pageId);
  const scope = useUi((s) => s.scope);
  const busy = useBrand((s) => s.busy);
  // `signed`: what is found depends on it.
  const parts = useMemo(() => (signed ? partsNow(kit, design) : []), [kit, design, signed]);
  const ids = design.pages.map((p) => p.id);
  const zones = scope === 'one' && pageId
    ? [{ name: 'This slide', ids: [pageId] }]
    : [{ name: 'First', ids: ids.slice(0, 1) }, { name: 'Middle', ids: ids.slice(1, -1) }, { name: 'Last', ids: ids.slice(1).slice(-1) }].filter((z) => z.ids.length);
  const form = formNow(parts);
  const give = (f: Partial<Form>) => runBrand(() => setForm(kit, { shape: 'round', fill: 'filled', ...form, ...f }));
  const signs = SIGNS.some((s) => parts.some((p) => p.kind === s && !p.hidden));
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <Title>Whose carousel it is</Title>
        {zones.map((z) => (
          <div key={z.name} className="flex items-center gap-2 text-xs">
            <span className="w-11 shrink-0">{z.name}</span>
            <div className="min-w-0 flex-1"><Choice<Shown | ''> label={`Name line: ${z.name.toLowerCase()}`} value={shownOn(parts, z.ids) ?? ''} options={SHOWN} onValue={(v) => { if (v) runBrand(() => showOn(kit, z.ids, v)); }} /></div>
          </div>
        ))}
      </section>
      <section className="space-y-2">
        <Title>Signs</Title>
        {SIGNS.map((s) => (
          <div key={s} className="flex items-center justify-between gap-1 text-xs whitespace-nowrap">
            <span>{s === 'engage' ? 'Like and comment' : SIGN_NAME[s]}</span>
            <span className="flex gap-1">{zones.map((z) => {
              const on = signOn(parts, z.ids, s);
              return <button key={z.name} type="button" disabled={busy} aria-pressed={on} aria-label={`${SIGN_NAME[s]}: ${z.name.toLowerCase()}`} onClick={() => runBrand(() => showSign(kit, s, z.ids, !on))} className={cn('rounded-md border border-border px-2 py-1 hover:border-primary disabled:opacity-60', on && 'bg-primary/15 text-primary')}>{z.name}</button>;
            })}</span>
          </div>
        ))}
        {signs ? (
          <>
            <Choice<Form['shape'] | ''> label="Form of the signs" value={form?.shape ?? ''} options={FORMS} onValue={(shape) => { if (shape) give({ shape }); }} />
            {form && form.shape !== 'plain' ? <Choice label="Filling of the signs" value={form.fill} options={FILLS} onValue={(fill) => give({ fill })} /> : null}
          </>
        ) : null}
        <p className="text-xs text-muted-foreground">Click one on the slide to move it or to change its size and colour.</p>
      </section>
    </div>
  );
}

function MyLook({ kit }: { kit: OwnBrand }) {
  const design = useCarousel((s) => s.view!.design);
  const brand = useCarousel((s) => s.loaded!.brand);
  const busy = useBrand((s) => s.busy);
  const { colors, fonts } = kit;
  const keep = () => runBrand(async () => {
    const [t, f] = [tokensNow(), resolveFonts(pageFonts(design, pageNow() ?? undefined), brand)];
    const saved = await saveKit({ words: kit.words, colors: { bg: t.bg!, ink: t.ink!, accent: t.accent!, ...(t.accent2 ? { accent2: t.accent2 } : {}) }, fonts: { heading: f.heading, body: f.body } });
    if (saved) notify('Saved. New carousels start with these colours and fonts.');
  });
  return (
    <section className="space-y-2">
      <Title>Your colours and fonts</Title>
      {colors ?? fonts ? (
        <>
          <div className="flex items-center gap-2 text-xs">
            {colors ? <span className="flex h-6 w-20 overflow-hidden rounded-md border border-border" aria-hidden>{[colors.bg, colors.ink, colors.accent, colors.accent2 ?? colors.accent].map((c, i) => <span key={i} className="flex-1" style={{ backgroundColor: c }} />)}</span> : null}
            {fonts ? <span className="min-w-0 truncate">{fonts.heading.family}, {fonts.body.family}</span> : null}
          </div>
          <Button size="sm" variant="secondary" className="w-full" disabled={busy} onClick={() => takeMyLook(kit)}>Use my colours and fonts</Button>
        </>
      ) : <p className="text-xs text-muted-foreground">None yet. New carousels get colours and fonts that suit their subject.</p>}
      <div className="flex justify-between gap-2 text-xs text-primary">
        <button type="button" disabled={busy} onClick={keep} className="hover:underline">Keep the ones of this carousel</button>
        {colors ?? fonts ? <button type="button" disabled={busy} onClick={() => runBrand(() => saveKit({ words: kit.words }))} className="hover:underline">Remove</button> : null}
      </div>
    </section>
  );
}
