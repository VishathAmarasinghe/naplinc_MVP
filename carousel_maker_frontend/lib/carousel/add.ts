'use client';

import { addText, type TextKind } from '@vb/hands';
import type { Asset } from '@vb/schema';
import { api, ApiError } from './api';
import { learn, notify, useCarousel } from './store';
import { startTyping } from './typing';

/** Pictures from the computer, and a text that is typed at once. The parts themselves are made in @vb/hands. */

export function addTextToType(kind: TextKind): void {
  const id = addText(kind);
  if (id) startTyping(id, undefined, true);
}

/** Sends a picture of the user to the carousel. Says what is wrong when it cannot be used. */
export async function uploadPicture(file: File): Promise<Asset | null> {
  const { loaded } = useCarousel.getState();
  if (!loaded) return null;
  try {
    const asset = await api.upload(loaded.projectId, await pictureFile(file));
    if (useCarousel.getState().loaded?.projectId !== loaded.projectId) return null;
    learn({ assets: { [asset.id]: asset } });
    return asset;
  } catch (e) {
    notify(e instanceof ApiError && e.status !== 0 ? e.message : `“${file.name}” could not be uploaded. Check the connection and try again.`);
    return null;
  }
}

/** What can be sent as a picture. */
export const pictureFile = async (file: File): Promise<File> => (file.type === 'image/svg+xml' ? painted(file) : file);

/** An SVG drawing as a picture: it can hold anything, so only what it shows is taken. Large enough to stay sharp. */
async function painted(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth || 512, img.naturalHeight || 512];
    const k = 1600 / Math.max(w, h);
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('empty');
    return new File([blob], file.name.replace(/\.svg$/i, '.png'), { type: 'image/png' });
  } catch {
    throw new ApiError(400, { message: `“${file.name}” could not be read as a drawing.` });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Opens the file dialog of the computer; null when it is closed without a choice. */
export const chooseFile = (): Promise<File | null> => new Promise((done) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
  input.onchange = () => done(input.files?.[0] ?? null);
  input.oncancel = () => done(null);
  input.click();
});
