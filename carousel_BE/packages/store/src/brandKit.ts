import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';
import {
  BRAND_NAME_MAX, FORMER_MAX, NO_WORDS, OwnBrandSchema, type Asset, type BrandPicture, type BrandPictureFile, type BrandWords, type OwnBrand, type OwnBrandInput,
} from '@vb/schema';
import { KeyedMutex } from './mutex.ts';
import type { Storage } from './storage.ts';

/** The user's own brand in the workspace: one until there is a login. Pictures lie beside it and are copied into a carousel that uses them. */

const FILE = 'brand/kit.json';

/** Somebody else changed it since it was read. */
export class StaleBrandError extends Error {
  constructor(readonly latest: OwnBrand) { super('The brand was changed elsewhere'); }
}

type Picture = { data: Buffer; ext: 'jpg' | 'png' | 'webp' } & Omit<BrandPictureFile, 'file'>;
export type BrandStore = {
  /** `fallback`: what holds before anything was entered. */
  read(): Promise<OwnBrand>;
  save(input: OwnBrandInput): Promise<OwnBrand>;
  setPicture(which: BrandPicture, picture: Picture | null): Promise<OwnBrand>;
  /** The picture as an asset of a carousel, copied there only once; null when there is none. */
  assetIn(projectId: string, which: BrandPicture): Promise<Asset | null>;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** One queue for everybody who works on the same workspace. */
const locks = new WeakMap<Storage, KeyedMutex>();

export function brandKit(store: Storage, first: OwnBrand): BrandStore {
  const lock = locks.get(store) ?? new KeyedMutex();
  locks.set(store, lock);
  const read = async (): Promise<OwnBrand> => {
    const buf = await store.readWorkspaceFile(FILE);
    return buf ? OwnBrandSchema.parse(JSON.parse(buf.toString('utf8'))) : structuredClone(first);
  };
  const change = (fn: (now: OwnBrand) => OwnBrand | Promise<OwnBrand>): Promise<OwnBrand> => lock.run('kit', async () => {
    const now = await read();
    const next = await fn(now);
    if (same(next, now)) return now;
    const saved = OwnBrandSchema.parse({ ...next, revision: now.revision + 1 });
    await store.writeWorkspaceFile(FILE, `${JSON.stringify(saved, null, 2)}\n`);
    return saved;
  });
  return {
    read,
    save: ({ revision, words, colors, fonts }) => change((now) => {
      if (revision !== now.revision) throw new StaleBrandError(now);
      const { colors: _c, fonts: _f, ...rest } = now;
      const were: BrandWords[] = same(words, now.words) || same(now.words, NO_WORDS) ? now.former : [now.words, ...now.former.filter((w) => !same(w, now.words))].slice(0, FORMER_MAX);
      return { ...rest, words, former: were, ...(colors ? { colors } : {}), ...(fonts ? { fonts } : {}) };
    }),
    setPicture: async (which, picture) => {
      let old: string | undefined;
      const next = await change(async (now) => {
        const { [which]: was, ...rest } = now;
        old = was?.file;
        if (!picture) return rest as OwnBrand;
        const { data, ext, ...about } = picture;
        const file = `${which}-${createHash('sha256').update(data).digest('hex').slice(0, 16)}.${ext}`;
        await store.writeWorkspaceFile(`brand/${file}`, data);
        return { ...rest, [which]: { file, ...about } } as OwnBrand;
      });
      // Carousels have copies of their own.
      if (old && old !== next[which]?.file) await rm(store.resolveFile(`brand/${old}`), { force: true });
      return next;
    },
    assetIn: (projectId, which) => lock.run('kit', async () => {
      const kit = await read();
      const picture = kit[which];
      if (!picture) return null;
      const known = Object.values(await store.listAssets(projectId)).find((a) => a.from === picture.file);
      if (known) return known;
      const data = await store.readWorkspaceFile(`brand/${picture.file}`);
      if (!data) return null;
      const { file, ...about } = picture;
      const whose = which === 'logo' ? `Logo of ${kit.words.company || kit.words.name}` : `Photo of ${kit.words.name}`;
      return store.saveAsset(projectId, { original: data, preview: data, ext: file.split('.').pop() as Picture['ext'] }, { ...about, alt: whose.trim().slice(0, BRAND_NAME_MAX + 20), from: file });
    }),
  };
}
