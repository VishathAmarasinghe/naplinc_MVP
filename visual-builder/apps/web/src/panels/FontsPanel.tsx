import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FONT_CATALOG, FONT_PAIRS, FONT_ROLES, pageFonts, resolveFonts, type FontRole } from '@vb/schema';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useFontsOf } from '../editor/preview-fonts.ts';
import { pageNow, useEditor } from '../editor/store.ts';
import { change, looks, pointing, setRoleFont } from '../editor/whole.ts';
import { PictureButton, Some } from '../editor/ui/filling.tsx';
import { PanelTitle } from './controls.tsx';

const JOBS: Record<FontRole, string> = { heading: 'Titles', secondary: 'Subtitles', body: 'Body text', accent: 'Accent' };
const PAIRS = [...FONT_PAIRS].sort((a, b) => Number(b.featured) - Number(a.featured));
const PAIR_FONTS = PAIRS.flatMap((p) => [p.heading, p.body]);

function useFontsNow() {
  const design = useEditor((s) => s.view!.design);
  const brand = useEditor((s) => s.loaded!.brand);
  useEditor((s) => s.pageId);
  return resolveFonts(pageFonts(design, pageNow() ?? undefined), brand);
}

/** Two fonts that go together, shown in themselves. */
export function FontPairs({ first }: { first: number }) {
  const now = useFontsNow();
  useFontsOf(PAIR_FONTS);
  return (
    <Some list={PAIRS} first={first} className="grid grid-cols-2 gap-2">
      {(p) => {
        const make = looks.fonts(p);
        return (
          <PictureButton key={p.slug} label={`${p.heading.family} with ${p.body.family}`} on={now.heading.family === p.heading.family && now.body.family === p.body.family} onClick={() => change(make, `Fonts ${p.heading.family}`)} {...pointing(make)}>
            <span className="block px-2 py-1.5 text-left">
              <span className="block truncate text-base leading-tight" style={{ fontFamily: `'${p.heading.family}'`, fontWeight: p.heading.weight }}>{p.heading.family}</span>
              <span className="block truncate text-xs text-muted-foreground" style={{ fontFamily: `'${p.body.family}'`, fontWeight: p.body.weight }}>{p.body.family}</span>
            </span>
          </PictureButton>
        );
      }}
    </Some>
  );
}

/** The fonts of the whole post: a ready pair, or font by font. */
export function FontsPanel() {
  const now = useFontsNow();
  return (
    <section aria-label="Fonts of the post" className="space-y-6">
      <FontPairs first={12} />
      <div className="space-y-2">
        <PanelTitle>Font by font</PanelTitle>
        {FONT_ROLES.map((r) => <FontOf key={r} role={r} family={now[r].family} weight={now[r].weight} />)}
      </div>
    </section>
  );
}

function FontOf({ role, family, weight }: { role: FontRole; family: string; weight: number }) {
  const [find, setFind] = useState('');
  const near = (weights: readonly number[]) => weights.reduce((b, w) => (Math.abs(w - weight) < Math.abs(b - weight) ? w : b), weights[0]!);
  const found = FONT_CATALOG.filter((f) => f.family.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{JOBS[role]}</span>
      <Popover onOpenChange={() => setFind('')}>
        <PopoverTrigger aria-label={`Font of ${JOBS[role].toLowerCase()}`} className="flex h-8 w-40 items-center justify-between gap-1 rounded-md border border-border px-2 text-sm hover:border-primary"><span className="truncate">{family}</span><ChevronDown className="size-3.5 shrink-0 opacity-60" /></PopoverTrigger>
        <PopoverContent className="w-60">
          <Input autoFocus placeholder="Find a font" aria-label="Find a font" value={find} onChange={(e) => setFind(e.target.value)} className="h-8" />
          <div className="max-h-64 overflow-y-auto">
            {found.map((f) => <button key={f.family} type="button" onClick={() => setRoleFont(role, { family: f.family, weight: near(f.weights) })} className={cn('block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted', f.family === family && 'text-primary')}>{f.family}</button>)}
            {found.length ? null : <p className="px-2 py-1.5 text-xs text-muted-foreground">No font called “{find.trim()}”.</p>}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
