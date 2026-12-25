import { useEffect, useState } from 'react';
import { LoaderCircle, Search, X } from 'lucide-react';
import type { PostTemplateCard, TemplateDensity } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { DENSITY_NAMES, densitiesOf, shown, stylesOf, tagName } from './gallery.ts';
import { TemplateDialog } from './TemplateDialog.tsx';
import { useTemplates } from './templatesStore.ts';

const ALL = 'all';

function FilterSelect({ label, all, value, options, onChange }: { label: string; all: string; value: string | null; options: { value: string; label: string }[]; onChange: (v: string | null) => void }) {
  const items = [{ value: ALL, label: all }, ...options];
  return (
    <Select items={items} value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : (v as string))}>
      <SelectTrigger aria-label={label} className="min-w-0 flex-1"><SelectValue /></SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

/** Search by words (on Enter, since each new wording asks OpenAI once) and the two free filters. */
function Controls({ list, wide }: { list: PostTemplateCard[]; wide: boolean }) {
  const { by, query, searching, setFilter, setQuery, search } = useTemplates();
  return (
    <div className={cn('flex gap-2', wide ? 'flex-wrap items-center' : 'flex-col')}>
      <form role="search" className={cn('relative', wide && 'min-w-56 flex-1')} onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <Search aria-hidden className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input aria-label="Search templates" placeholder="Describe it, then press Enter" value={query} maxLength={200} onChange={(e) => setQuery(e.target.value)} className="pr-8 pl-8" />
        {searching
          ? <LoaderCircle aria-label="Searching" className="absolute top-2 right-2.5 size-4 animate-spin text-muted-foreground" />
          : query && <Button type="button" variant="ghost" size="icon-xs" aria-label="Clear search" className="absolute top-1 right-1" onClick={() => setQuery('')}><X /></Button>}
      </form>
      <div className={cn('flex gap-2', wide && 'w-80 max-w-full')}>
        <FilterSelect label="Style" all="All styles" value={by.style} options={stylesOf(list, by).map((v) => ({ value: v, label: tagName(v) }))} onChange={(style) => setFilter({ style })} />
        <FilterSelect label="Amount of text" all="Any amount" value={by.density} options={densitiesOf(list, by).map((v) => ({ value: v, label: DENSITY_NAMES[v] }))} onChange={(d) => setFilter({ density: d as TemplateDensity | null })} />
      </div>
    </div>
  );
}

const FIRST = 10;
const MORE = 20;

/** All post templates. `wide`: a part of the start page, a few at first; otherwise the panel. */
export function TemplateGallery({ wide = false }: { wide?: boolean }) {
  const { list, failed, by, found, searchFailed, load, showAll } = useTemplates();
  const [upTo, setUpTo] = useState(FIRST);
  const [picked, setPicked] = useState<PostTemplateCard | null>(null);
  useEffect(() => { void load(); }, [load]);

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        The templates could not be loaded.
        <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!list) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Loading the templates</p>;

  const cards = shown(list, by, found?.slugs ?? null);
  const narrowed = Boolean(found || by.style || by.density);
  return (
    <div className="flex flex-col gap-3">
      <Controls list={list} wide={wide} />
      <div className="flex min-h-7 items-center justify-between gap-2 text-xs text-muted-foreground">
        <p role="status">
          {found ? `Best matches for “${found.text}”` : `${cards.length} ${cards.length === 1 ? 'template' : 'templates'}`}
          {found && !found.ranked ? '. Only the exact words were compared; the full search is not available now.' : ''}
        </p>
        {narrowed && <Button size="xs" variant="ghost" onClick={showAll}>Show all</Button>}
      </div>
      {searchFailed && <p role="alert" className="text-sm text-destructive">The search did not work. Press Enter to try again.</p>}
      {cards.length === 0 && <p className="text-sm text-muted-foreground">Nothing found. Try other words or fewer filters.</p>}
      <ul aria-label="Templates" className={cn('grid gap-3', wide ? 'grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-2')}>
        {(wide ? cards.slice(0, upTo) : cards).map((t) => (
          <li key={t.slug}>
            <button type="button" data-template={t.slug} onClick={() => setPicked(t)} className="group block w-full rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <img src={t.picture} alt="" loading="lazy" className="aspect-4/5 w-full rounded-lg border bg-muted object-cover transition-shadow group-hover:shadow-md" />
              <span className="block truncate pt-1 text-xs">{t.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {wide && cards.length > upTo && <Button variant="outline" className="mt-3 self-center" onClick={() => setUpTo(upTo + MORE)}>Show more templates</Button>}
      {picked && <TemplateDialog key={picked.slug} template={picked} onClose={() => setPicked(null)} />}
    </div>
  );
}
