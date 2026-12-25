'use client';

import { ALL_PALETTES, FILE_MAX_BYTES, FILES_PER_RUN, FONT_PAIRS, GRADIENTS, MAX_PAGES, MIN_SLIDES, PATTERNS, TEXTURES, type GroundChoice } from '@vb/schema';
import { groundOf } from '@vb/ops';
import { FileText, LoaderCircle, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { chooseFile, uploadPicture } from '@/lib/carousel/add';
import { api } from '@/lib/carousel/api';
import { loadBrand, useBrand } from '@/lib/carousel/brand';
import { useFontsOf } from '@/lib/carousel/preview-fonts';
import { openStart, setStart, useStart } from '@/lib/carousel/start';
import { notify, useCarousel } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';
import { LayerPicture, patternPicture, PictureButton, Some } from '../filling';

/** What can be decided before the agents begin. Everything has an answer already: a carousel needs only the idea. */
export function StartOptions() {
  const projectId = useCarousel((s) => s.loaded!.projectId);
  const mine = useStart((s) => s.projectId === projectId);
  const slides = useStart((s) => s.slides);
  const search = useStart((s) => s.search);
  const template = useStart((s) => s.template);
  useEffect(() => { openStart(projectId); void loadBrand(); }, [projectId]);
  if (!mine) return null;
  return (
    <section aria-label="Options" className="flex flex-col gap-2 text-xs">
      <Files projectId={projectId} />
      <Row name="Slides">
        <select aria-label="Number of slides" value={slides ?? ''} onChange={(e) => setStart({ slides: Number(e.target.value) || null })} className={FIELD}>
          <option value="">As many as it needs</option>
          {Array.from({ length: MAX_PAGES - MIN_SLIDES + 1 }, (_, i) => MIN_SLIDES + i).map((n) => <option key={n} value={n}>{n} slides</option>)}
        </select>
      </Row>
      <Row name="Search the web"><Switch size="sm" aria-label="Search the web" checked={search} onCheckedChange={(on) => setStart({ search: on })} /></Row>
      {template ? <Row name="Template"><Chosen text={template.name} label="Without this template" onClear={() => setStart({ template: null })} /></Row> : null}
      <Colours /><FontChoice /><Ground /><Signed />
    </section>
  );
}

const FIELD = 'flex h-7 w-40 items-center justify-between gap-1 rounded-md border border-border bg-background px-2 text-xs hover:border-primary';
const Row = ({ name, children }: { name: string; children: React.ReactNode }) => <div className="flex min-h-7 items-center justify-between gap-3"><span className="text-muted-foreground">{name}</span>{children}</div>;
const Chosen = ({ text, label, onClear }: { text: string; label: string; onClear: () => void }) => <span className={FIELD}><span className="truncate">{text}</span><button type="button" aria-label={label} title={label} onClick={onClear} className="shrink-0 text-muted-foreground hover:text-foreground"><X className="size-3" /></button></span>;

/** One choice behind a button: what holds now, and the list to pick another from. */
function Pick({ name, now, children, onClear }: { name: string; now: React.ReactNode; children: (close: () => void) => React.ReactNode; /** Set: there is a choice to take back. */ onClear?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Row name={name}>
      <span className="flex items-center gap-1">
        {onClear ? <button type="button" aria-label={`${name}: let the designer choose`} title="Let the designer choose" onClick={onClear} className="text-muted-foreground hover:text-foreground"><X className="size-3" /></button> : null}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger aria-label={name} className={FIELD}>{now}</PopoverTrigger>
          <PopoverContent side="left" align="end" className="max-h-[70vh] w-72 overflow-y-auto">{children(() => setOpen(false))}</PopoverContent>
        </Popover>
      </span>
    </Row>
  );
}
/** What holds without a choice: the brand of the user where it says something, else the designer. */
const Free = ({ brand }: { brand: boolean }) => <span className="truncate text-muted-foreground">{brand ? 'As in my brand' : 'The designer chooses'}</span>;

function Colours() {
  const colors = useStart((s) => s.colors);
  const brand = useBrand((s) => !!s.kit?.colors);
  const strip = (c: { bg: string; ink: string; accent: string; accent2?: string }, className: string) => <span className={cn('flex w-full overflow-hidden', className)}>{[c.bg, c.ink, c.accent, c.accent2 ?? c.accent].map((x, i) => <span key={i} className={i ? 'flex-1' : 'flex-[2]'} style={{ backgroundColor: x }} />)}</span>;
  return (
    <Pick name="Colours" now={colors ? strip(colors, 'h-4 rounded') : <Free brand={brand} />} onClear={colors ? () => setStart({ colors: null }) : undefined}>
      {(close) => <Some list={ALL_PALETTES} first={18} className="grid grid-cols-3 gap-2">{(p) => <PictureButton key={p.slug} label={`Palette ${p.slug.replace('-', ' ')}`} on={colors?.slug === p.slug} onClick={() => { setStart({ colors: { ...p.colors, slug: p.slug } }); close(); }}>{strip(p.colors, 'h-9')}</PictureButton>}</Some>}
    </Pick>
  );
}

const PAIRS = [...FONT_PAIRS].sort((a, b) => Number(b.featured) - Number(a.featured));
const PAIR_FONTS = PAIRS.flatMap((p) => [p.heading, p.body]);
function FontChoice() {
  const fonts = useStart((s) => s.fonts);
  const brand = useBrand((s) => !!s.kit?.fonts);
  useFontsOf(PAIR_FONTS);
  return (
    <Pick name="Fonts" now={fonts ? <span className="truncate" style={{ fontFamily: `'${fonts.heading.family}'` }}>{fonts.heading.family}</span> : <Free brand={brand} />} onClear={fonts ? () => setStart({ fonts: null }) : undefined}>
      {(close) => <Some list={PAIRS} first={10} className="grid grid-cols-2 gap-2">{(p) => (
        <PictureButton key={p.slug} label={`${p.heading.family} with ${p.body.family}`} on={fonts?.heading.family === p.heading.family && fonts.body.family === p.body.family} onClick={() => { setStart({ fonts: { heading: p.heading, body: p.body } }); close(); }}>
          <span className="block px-2 py-1.5 text-left"><span className="block truncate text-base leading-tight" style={{ fontFamily: `'${p.heading.family}'`, fontWeight: p.heading.weight }}>{p.heading.family}</span><span className="block truncate text-xs text-muted-foreground" style={{ fontFamily: `'${p.body.family}'` }}>{p.body.family}</span></span>
        </PictureButton>
      )}</Some>}
    </Pick>
  );
}

const GROUNDS: (GroundChoice & { label: string })[] = [
  { kind: 'plain', name: '', label: 'Plain colour' },
  ...PATTERNS.map((p) => ({ kind: 'pattern' as const, name: p.slug, label: p.name })), ...GRADIENTS.map((g) => ({ kind: 'gradient' as const, name: g.slug, label: g.name })), ...TEXTURES.map((t) => ({ kind: 'texture' as const, name: t.slug, label: t.name })),
];
function Ground() {
  const background = useStart((s) => s.background);
  const is = (g: GroundChoice) => background?.kind === g.kind && background.name === g.name;
  const now = GROUNDS.find(is);
  return (
    <Pick name="Background" now={now ? <span className="truncate">{now.label}</span> : <Free brand={false} />} onClear={now ? () => setStart({ background: null }) : undefined}>
      {(close) => <Some list={GROUNDS} first={16} className="grid grid-cols-4 gap-1.5">{({ label, ...g }) => <PictureButton key={g.kind + g.name} label={label} on={is(g)} onClick={() => { setStart({ background: g }); close(); }}><LayerPicture layers={g.kind === 'pattern' ? patternPicture(g.name as never) : groundOf(g)} /></PictureButton>}</Some>}
    </Pick>
  );
}

/** Who signs the carousel, with logo and photo. */
function Signed() {
  const sign = useStart((s) => s.sign);
  const logo = useStart((s) => s.logo);
  const photo = useStart((s) => s.photo);
  const kit = useBrand((s) => s.kit);
  const [busy, setBusy] = useState<'logo' | 'photo' | null>(null);
  const mine = { name: kit?.words.name || kit?.words.company || '', handle: kit?.words.handle ?? '' };
  const now = sign ?? mine;
  // A carousel signed by somebody else has not the user's photo.
  const byBrand = !sign && !!kit?.photo;
  const pick = async (which: 'logo' | 'photo') => {
    const file = await chooseFile();
    if (!file) return;
    setBusy(which);
    const a = await uploadPicture(file);
    setBusy(null);
    if (a) setStart({ [which]: { id: a.id, name: file.name } });
  };
  const picture = (which: 'logo' | 'photo', value: { id: string; name: string } | null, inBrand: boolean) => (
    <Row name={which === 'logo' ? 'Logo' : 'Photo'}>
      {value ? <Chosen text={value.name} label={`Remove the ${which}`} onClear={() => setStart({ [which]: null })} />
        : <button type="button" disabled={!!busy} onClick={() => void pick(which)} className={FIELD}><span className="truncate text-muted-foreground">{inBrand ? 'As in my brand' : 'Choose a picture'}</span>{busy === which ? <LoaderCircle className="size-3 animate-spin" /> : null}</button>}
    </Row>
  );
  return (
    <Pick name="Signed by" now={<span className="truncate">{now.name || 'Nobody'}</span>} onClear={sign || logo || photo !== null ? () => setStart({ sign: null, logo: null, photo: null }) : undefined}>
      {() => (
        <div className="space-y-2 text-xs">
          <Row name="Name"><Input aria-label="Name on the slides" maxLength={40} value={now.name} onChange={(e) => setStart({ sign: { ...now, name: e.target.value } })} className="h-7 w-40 text-xs" /></Row>
          <Row name="Handle"><Input aria-label="Handle on the slides" maxLength={40} value={now.handle} placeholder="@name" onChange={(e) => setStart({ sign: { ...now, handle: e.target.value } })} className="h-7 w-40 text-xs" /></Row>
          {picture('logo', logo, !sign && !!kit?.logo && (!kit.words.name || !kit.words.company))}
          {photo !== false ? picture('photo', photo, byBrand) : null}
          {byBrand && !photo ? <Row name="Show my photo"><Switch size="sm" aria-label="Show my photo" checked={photo !== false} onCheckedChange={(on) => setStart({ photo: on ? null : false })} /></Row> : null}
        </div>
      )}
    </Pick>
  );
}

const TYPES = '.pdf,.txt,.md,application/pdf,text/plain,text/markdown';
/** Documents the content agent reads. They lie with the carousel, so they are still there after a reload. */
function Files({ projectId }: { projectId: string }) {
  const files = useStart((s) => s.files);
  const [busy, setBusy] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const add = async (list: File[]) => {
    const room = FILES_PER_RUN - useStart.getState().files.length;
    if (list.length > room) notify(`A carousel can be made from ${FILES_PER_RUN} files.`);
    const taken = list.slice(0, Math.max(0, room));
    setBusy((n) => n + taken.length);
    for (const f of taken) {
      try {
        if (f.size > FILE_MAX_BYTES) throw new Error(`“${f.name}” is larger than ${Math.round(FILE_MAX_BYTES / 1024 / 1024)} MB.`);
        const up = await api.uploadFile(projectId, f);
        if (useStart.getState().projectId === projectId) setStart({ files: [...useStart.getState().files, { id: up.id, name: up.name }] });
        if (up.truncated) notify(`“${up.name}” is long: only its first part is read.`);
      } catch (e) { notify(e instanceof Error ? e.message : String(e)); }
      setBusy((n) => n - 1);
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      {files.length ? <ul aria-label="Files" className="flex flex-col gap-1">{files.map((f) => <li key={f.id} className="flex items-center gap-1.5 rounded-md bg-muted px-2 py-1"><FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><span className="min-w-0 flex-1 truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} onClick={() => setStart({ files: files.filter((x) => x.id !== f.id) })} className="text-muted-foreground hover:text-foreground"><X className="size-3" /></button></li>)}</ul> : null}
      <input ref={input} type="file" multiple hidden accept={TYPES} aria-label="Files for the carousel" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <Row name="Files"><button type="button" disabled={busy > 0 || files.length >= FILES_PER_RUN} onClick={() => input.current?.click()} className={cn(FIELD, 'disabled:opacity-50')}><span className="truncate text-muted-foreground">PDF, text or Markdown</span>{busy ? <LoaderCircle className="size-3 animate-spin" aria-label="Uploading" /> : <Plus className="size-3" />}</button></Row>
    </div>
  );
}
