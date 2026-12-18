/** Shared layout classes for full-width preset picker dialogs. */
export const PICKER_DIALOG_CONTENT_CLASS =
  "flex h-[min(85vh,820px)] w-[min(70vw,calc(100vw-2rem))] max-w-[70vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-[70vw]";

export const PICKER_DIALOG_GRID_CLASS =
  "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3";

/** Main preview area for font and palette picker cards (portrait 4:5). */
export const PICKER_CARD_PREVIEW_CLASS =
  "aspect-[4/5] w-full overflow-hidden rounded-xl border border-border/60 shadow-sm";

export const PICKER_CARD_SKELETON_CLASS =
  "aspect-[4/5] w-full animate-pulse rounded-xl bg-muted";
