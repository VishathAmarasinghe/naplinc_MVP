import type { BrandKit } from '@vb/schema';

export type RenderMode = 'canvas' | 'export' | 'thumbnail' | 'baseline';

/** Everything a render needs besides the design. The browser and the server differ only here. */
export type RenderCtx = {
  brand: BrandKit;
  /** SVG markup for an icon name like 'tabler:key'; undefined when the set has no such icon. */
  icon: (name: string) => string | undefined;
  /** Preview file URL for an asset id. */
  assetUrl: (assetId: string) => string;
  /** Original size (for the crop ratio and blur warning) and average brightness (0–1) of each asset. */
  assets: Record<string, { width: number; height: number; brightness: number }>;
  /** '/files' in the browser, 'http://vb.local/files' on the server. */
  filesBaseUrl: string;
  mode: RenderMode;
};
