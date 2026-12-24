import { Hono, type Context } from 'hono';
import { processUpload, UPLOAD_MESSAGES, UploadError } from '@vb/assets';
import { firstBrand, OwnBrandInputSchema, PICTURES, UPLOAD_MAX_BYTES, type BrandPicture } from '@vb/schema';
import { brandKit, NotFoundError, StaleBrandError, type BrandStore } from '@vb/store';
import { BadRequest, type AppDeps } from '../app.ts';
import { atMost } from '../guard.ts';

const STATUS = { too_large: 413, unsupported: 415, corrupt: 422 } as const;
/** Large enough to stay sharp in the largest size it is shown in. */
const SIDE: Record<BrandPicture, number> = { photo: 1024, logo: 1600 };
const MAX_PIXELS = 100_000_000;

const pictureOf = (c: Context): BrandPicture => {
  const which = PICTURES.find((p) => p === c.req.param('which'));
  if (!which) throw new NotFoundError('There is no such picture');
  return which;
};

const kitOf = ({ store, brand }: AppDeps): BrandStore => brandKit(store, firstBrand(brand));

/** GET /api/brand: what this program draws with. /api/brand/kit: the user's own brand, with its photo and logo. */
export function brandRoutes(deps: AppDeps): Hono {
  const kit = kitOf(deps);
  return new Hono()
    .get('/', (c) => c.json(deps.brand))
    .get('/kit', async (c) => c.json(await kit.read()))
    .put('/kit', atMost(0, 'Too much text'), async (c) => {
      const input = OwnBrandInputSchema.parse(await c.req.json().catch(() => null));
      try {
        return c.json(await kit.save(input));
      } catch (e) {
        if (e instanceof StaleBrandError) return c.json({ error: 'stale', message: e.message, latest: e.latest }, 409);
        throw e;
      }
    })
    .post('/kit/:which', atMost(UPLOAD_MAX_BYTES, UPLOAD_MESSAGES.too_large), async (c) => {
      const which = pictureOf(c);
      const file = (await c.req.parseBody())['file'];
      if (!(file instanceof File)) throw new BadRequest('Missing file field "file"');
      try {
        const up = await processUpload(Buffer.from(await file.arrayBuffer()), { maxSide: SIDE[which], maxPixels: MAX_PIXELS });
        return c.json(await kit.setPicture(which, { data: up.original, ext: up.ext, mime: up.mime, width: up.width, height: up.height, brightness: up.brightness }), 201);
      } catch (e) {
        if (e instanceof UploadError) return c.json({ error: e.code, message: e.message }, STATUS[e.code]);
        throw e;
      }
    })
    .delete('/kit/:which', async (c) => c.json(await kit.setPicture(pictureOf(c), null)));
}

/** POST /api/projects/:id/brand/:which: the photo or the logo as a picture of this carousel. */
export function projectBrandRoutes(deps: AppDeps): Hono {
  const kit = kitOf(deps);
  return new Hono().post('/:id/brand/:which', async (c) => {
    const id = c.req.param('id');
    await deps.store.getProject(id);
    const asset = await kit.assetIn(id, pictureOf(c));
    if (!asset) throw new NotFoundError('Your brand has no such picture');
    return c.json(asset);
  });
}
