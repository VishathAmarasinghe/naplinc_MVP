import type { CarouselAsset } from '@/lib/editor/carousel-document/schema';
import { readImageFileAsDataUrl } from '@/lib/editor/handle-intro-storage';

export function createAssetId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}`;
}

export async function createImageAssetFromFile(
  file: File,
  prefix: string
): Promise<CarouselAsset> {
  const dataUrl = await readImageFileAsDataUrl(file);
  return {
    id: createAssetId(prefix),
    kind: 'image',
    dataUrl,
    createdAt: new Date().toISOString(),
  };
}
