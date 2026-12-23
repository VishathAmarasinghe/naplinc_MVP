import type { BrandKit, ImageNode } from '@vb/schema';

export type Crop = { imgW: number; imgH: number; left: number; top: number; sourcePxAcross: number };

const r2 = (v: number) => Math.round(v * 100) / 100 + 0; // + 0 turns -0 into 0
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Where the picture sits inside its frame: scaled to cover the frame times `zoom`, with the focus point
 * centred as far as possible while the frame stays filled. `natural` is the asset's original size.
 */
export function computeCrop(
  natural: { w: number; h: number }, frame: { w: number; h: number }, focus: { x: number; y: number }, zoom: number, flip?: boolean,
): Crop {
  const scale = Math.max(frame.w / natural.w, frame.h / natural.h) * zoom;
  const imgW = natural.w * scale;
  const imgH = natural.h * scale;
  const fx = flip ? 1 - focus.x : focus.x;
  return {
    imgW: r2(imgW),
    imgH: r2(imgH),
    left: r2(clamp(frame.w / 2 - fx * imgW, frame.w - imgW, 0)),
    top: r2(clamp(frame.h / 2 - focus.y * imgH, frame.h - imgH, 0)),
    sourcePxAcross: r2(frame.w / scale),
  };
}

/** 'May look blurry: only 720px for a 1080px frame' when the crop has fewer source pixels than the frame is wide. */
export function blurWarning(crop: Crop, frameW: number): string | null {
  if (crop.sourcePxAcross >= frameW) return null;
  return `May look blurry: only ${Math.round(crop.sourcePxAcross)}px for a ${frameW}px frame`;
}

export function shapeCss(shape: ImageNode['frame']['shape'], frame: { w: number; h: number }, brand: BrandKit): string {
  switch (shape) {
    case 'rect': return 'border-radius:0';
    case 'rounded': return `border-radius:${brand.radius.medium}px`;
    case 'oval': return 'border-radius:50%';
    case 'arch': return `border-radius:${frame.w / 2}px ${frame.w / 2}px 0 0`;
  }
}
