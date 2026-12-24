'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/carousel/api';

/** Icons of the backend's sets, by words. */
export function IconSearch({ onPick }: { onPick: (name: string) => void }) {
  const [find, setFind] = useState('');
  const [found, setFound] = useState<{ name: string; svg: string }[] | null>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const names = (await api.findIcons(find.trim() || 'star')).map((x) => x.name);
        const svgs = names.length ? await api.iconSvgs(names) : {};
        if (!current) return;
        setFailed(false);
        setFound(names.flatMap((name) => (svgs[name] ? [{ name, svg: svgs[name] }] : [])));
      } catch { if (current) setFailed(true); }
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [find]);
  return (
    <div className="space-y-2">
      <Input placeholder="Search icons, like “drop”" aria-label="Search icons" value={find} onChange={(e) => setFind(e.target.value)} className="h-8" />
      {failed ? <p className="text-xs text-destructive">The icons could not be loaded.</p> : found?.length === 0 && find.trim() ? <p className="text-xs text-muted-foreground">No icon for “{find.trim()}”.</p> : null}
      <div className="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto">
        {found?.map((i) => (
          <button
            key={i.name} type="button" title={i.name.split(':')[1]?.replace(/-/g, ' ')} aria-label={`Icon ${i.name}`} onClick={() => onPick(i.name)}
            className="flex aspect-square items-center justify-center rounded-md hover:bg-primary/10 hover:text-primary [&_svg]:size-5"
            // The icon files of our own server, without anything from a user.
            dangerouslySetInnerHTML={{ __html: i.svg }}
          />
        ))}
      </div>
    </div>
  );
}
