import { Hono } from 'hono';
import type { IconIndex } from '@vb/assets';

const MAX_LIMIT = 50;
const MAX_NAMES = 200;

export function iconRoutes(icons: IconIndex): Hono {
  const r = new Hono();

  r.get('/search', (c) => {
    const q = c.req.query('q') ?? '';
    const n = Number(c.req.query('limit') ?? 12);
    const limit = Number.isFinite(n) ? Math.min(MAX_LIMIT, Math.max(1, Math.floor(n))) : 12;
    return c.json(icons.search(q, limit));
  });

  r.get('/svg', (c) => {
    const names = (c.req.query('names') ?? '').split(',').filter(Boolean).slice(0, MAX_NAMES);
    const out: Record<string, string> = {};
    for (const name of names) {
      const svg = icons.get(name);
      if (svg !== undefined) out[name] = svg;
    }
    return c.json(out);
  });

  return r;
}
