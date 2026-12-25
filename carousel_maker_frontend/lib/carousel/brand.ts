'use client';

import { myLookOps, setStage } from '@vb/hands';
import { create } from 'zustand';
import type { BrandPicture, OwnBrand, OwnBrandInput } from '@vb/schema';
import { pictureFile } from './add';
import { api, ApiError } from './api';
import { learn, notify, useCarousel } from './store';
import { change } from './whole';

/** The user's brand on the server. How it is put on the slides is in @vb/hands. */

export const useBrand = create<{ kit: OwnBrand | null; failed: boolean; busy: boolean }>()(() => ({ kit: null, failed: false, busy: false }));
/** One thing at a time: a second click while pictures are on their way would work on slides that are about to change. */
export function runBrand(job: () => Promise<unknown>): void {
  if (useBrand.getState().busy) return;
  useBrand.setState({ busy: true });
  void job().catch((e: unknown) => { console.error(e); notify('That did not work. Try again.'); }).finally(() => useBrand.setState({ busy: false }));
}
export async function loadBrand(): Promise<void> {
  try { useBrand.setState({ kit: await api.ownBrand(), failed: false }); } catch { useBrand.setState({ failed: true }); }
}

/** The pictures of the brand as pictures of this carousel. */
setStage({
  async brandPictures(which) {
    const [id, { kit }] = [useCarousel.getState().loaded?.projectId, useBrand.getState()];
    if (!id || !kit) return null;
    try {
      const got = await Promise.all(which.filter((w) => kit[w]).map(async (w) => [w, await api.brandAsset(id, w)] as const));
      if (useCarousel.getState().loaded?.projectId !== id) return null;
      learn({ assets: Object.fromEntries(got.map(([, a]) => [a.id, a])) });
      return Object.fromEntries(got);
    } catch (e) {
      notify(e instanceof ApiError && e.status ? `Your pictures could not be used: ${e.message}.` : 'Your pictures could not be used. Check the connection and try again.');
      return null;
    }
  },
});

/** Colours and fonts of the brand, in one step. */
export const takeMyLook = (kit: Pick<OwnBrand, 'colors' | 'fonts'>): void => change((d, scope) => myLookOps(d, kit, scope), 'Your colours and fonts');

// ── The kit on the server ────────────────────────────────────────────────────────────────────────────────────────

/** Another tab may have changed it: then the newest state is shown and nothing is written over it. */
export async function saveKit(input: Omit<OwnBrandInput, 'revision'>): Promise<OwnBrand | null> {
  const { kit } = useBrand.getState();
  if (!kit) return null;
  try {
    const next = await api.saveOwnBrand({ revision: kit.revision, ...input });
    useBrand.setState({ kit: next });
    return next;
  } catch (e) {
    const latest = e instanceof ApiError && e.status === 409 ? (e.body as { latest?: OwnBrand }).latest : undefined;
    if (latest) { useBrand.setState({ kit: latest }); notify('Your brand was changed in another tab. Its newest state is shown; enter your change again.'); }
    else notify(e instanceof ApiError && e.status === 400 ? 'Your brand could not be saved: something in it is not allowed.' : 'Your brand could not be saved. Check the connection and try again.');
    return null;
  }
}
export async function setKitPicture(which: BrandPicture, file: File | null): Promise<OwnBrand | null> {
  try {
    const kit = file ? await api.uploadBrandPicture(which, await pictureFile(file)) : await api.removeBrandPicture(which);
    useBrand.setState({ kit });
    return kit;
  } catch (e) {
    notify(e instanceof ApiError && e.status !== 0 ? `${e.message}.` : 'The picture could not be saved. Check the connection and try again.');
    return null;
  }
}
