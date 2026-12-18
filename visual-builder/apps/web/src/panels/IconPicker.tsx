import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '../api.ts';

/** Icon SVGs shown as images (data URIs): nothing from the file runs in the app. */
const dataUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

function useIconSvgs(names: string[]): Record<string, string> {
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const key = names.join(',');
  useEffect(() => {
    if (!key) return;
    let live = true;
    api.iconSvgs(key.split(',')).then((r) => live && setSvgs((s) => ({ ...s, ...r }))).catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return svgs;
}

/** The current icon and a button that opens a search (debounced 200 ms) over the icon set by meaning. */
export function IconPicker({ value, label, onPick }: { value: string; label: string; onPick: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<string[]>([]);
  const svgs = useIconSvgs([value, ...results]);

  useEffect(() => {
    if (!open || !q.trim()) {
      setResults([]);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      api.searchIcons(q.trim()).then((hits) => live && setResults(hits.map((h) => h.name))).catch(() => live && setResults([]));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, open]);

  return (
    <div className="space-y-1.5">
      <Button size="sm" variant="outline" aria-label={`${label}: ${value}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="w-full justify-start">
        {svgs[value] ? <img alt="" src={dataUri(svgs[value]!)} className="size-4" /> : <span className="size-4 rounded border border-dashed" />}
        <span className="truncate font-mono text-xs">{value}</span>
      </Button>
      {open && (
        <div role="dialog" aria-label={`Choose ${label.toLowerCase()}`} className="space-y-2 rounded-md border p-2">
          <div className="relative">
            <Search className="absolute top-1.5 left-2 size-3.5 text-muted-foreground" />
            <Input autoFocus aria-label="Search icons" placeholder="Search by meaning, e.g. growth" value={q} onChange={(e) => setQ(e.target.value)} className="h-7 pl-7" />
          </div>
          <div className="grid grid-cols-6 gap-1">
            {results.map((name) => (
              <button
                key={name}
                type="button"
                title={name}
                aria-label={name}
                className="flex aspect-square items-center justify-center rounded hover:bg-muted"
                onClick={() => {
                  onPick(name);
                  setOpen(false);
                  setQ('');
                }}
              >
                {svgs[name] ? <img alt="" src={dataUri(svgs[name]!)} className="size-5" /> : null}
              </button>
            ))}
          </div>
          {q.trim() && results.length === 0 && <p className="text-xs text-muted-foreground">No icons found.</p>}
        </div>
      )}
    </div>
  );
}
