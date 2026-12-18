import { useEffect, useMemo, useState } from 'react';
import { collectIconNames, type RenderCtx, type RenderMode } from '@vb/renderer';
import { api } from '../api.ts';
import { useProject } from '../state/projectStore.ts';

// Icon SVGs by name, shared by every canvas and thumbnail; null marks a name the set does not have.
const iconCache = new Map<string, string | null>();
const inFlight = new Map<string, Promise<void>>();

/** Fetches the names not cached yet, one request per batch, never twice for the same name. */
function ensureIcons(names: string[]): Promise<void> {
  const todo = names.filter((n) => !iconCache.has(n) && !inFlight.has(n));
  if (todo.length > 0) {
    const p = api.iconSvgs(todo)
      .then((found) => { for (const n of todo) iconCache.set(n, found[n] ?? null); })
      .catch(() => { for (const n of todo) iconCache.set(n, null); })
      .finally(() => { for (const n of todo) inFlight.delete(n); });
    for (const n of todo) inFlight.set(n, p);
  }
  return Promise.all(names.map((n) => inFlight.get(n)).filter(Boolean)).then(() => undefined);
}

/** The browser's render context, or null until the brand, design and the design's icons are loaded. */
export function useRenderCtx(mode: RenderMode = 'canvas'): RenderCtx | null {
  const brand = useProject((s) => s.brand);
  const design = useProject((s) => s.design);
  const assets = useProject((s) => s.assets);
  const projectId = useProject((s) => s.meta?.id ?? null);
  const names = useMemo(() => (design ? collectIconNames(design) : []), [design]);
  const key = names.join(',');
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const ready = names.every((n) => iconCache.has(n));

  useEffect(() => {
    let live = true;
    void ensureIcons(names).then(() => { if (live) setLoadedKey(key); });
    return () => { live = false; };
    // names is derived from key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useMemo(() => {
    if (!brand || !design || !projectId || !ready) return null;
    const sizes: RenderCtx['assets'] = {};
    for (const [id, a] of Object.entries(assets)) sizes[id] = { width: a.width, height: a.height, brightness: a.brightness };
    return {
      brand,
      icon: (name) => iconCache.get(name) ?? undefined,
      assetUrl: (id) => `/files/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assets[id]?.preview ?? id)}`,
      assets: sizes,
      filesBaseUrl: '/files',
      mode,
    };
  }, [brand, design, projectId, assets, ready, mode, loadedKey]);
}
