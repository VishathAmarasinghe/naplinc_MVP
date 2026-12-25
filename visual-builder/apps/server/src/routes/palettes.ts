import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { PaletteColorsSchema } from '@vb/schema';
import type { Storage } from '@vb/store';

/** "Your palettes": colours the user saved. One list on this server until there is a login. */

const FILE = 'palettes.json';
const MAX = 60;
const OwnPaletteSchema = z.object({ slug: z.string().min(1), name: z.string().min(1).max(40), colors: PaletteColorsSchema }).strict();
type OwnPalette = z.infer<typeof OwnPaletteSchema>;
const Body = z.object({ name: z.string().trim().min(1).max(40), colors: PaletteColorsSchema }).strict();

export function paletteRoutes(store: Storage): Hono {
  let last: Promise<unknown> = Promise.resolve();
  const read = async (): Promise<OwnPalette[]> => {
    const buf = await store.readWorkspaceFile(FILE);
    return buf ? z.array(OwnPaletteSchema).parse(JSON.parse(buf.toString('utf8'))) : [];
  };
  /** One change after the other: two at once would lose one. */
  const change = (fn: (list: OwnPalette[]) => OwnPalette[]): Promise<OwnPalette[]> => {
    const next = last.catch(() => undefined).then(async () => {
      const list = fn(await read());
      await store.writeWorkspaceFile(FILE, JSON.stringify(list, null, 2));
      return list;
    });
    last = next;
    return next;
  };
  return new Hono()
    .get('/', async (c) => c.json(await read()))
    .post('/', async (c) => {
      const { name, colors } = Body.parse(await c.req.json().catch(() => null));
      return c.json(await change((list) => [{ slug: `yours-${randomBytes(5).toString('hex')}`, name, colors }, ...list].slice(0, MAX)), 201);
    })
    .delete('/:slug', async (c) => c.json(await change((list) => list.filter((p) => p.slug !== c.req.param('slug')))));
}
