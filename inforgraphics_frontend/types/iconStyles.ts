/** Iconify collection + icon name, served by the local icons-server (Iconify API). */
export type IconDefinition = {
  /** Collection prefix, e.g. `material-symbols`, `ph`, `tabler`. */
  prefix: string;
  /** Icon name within the collection (without `.svg`). */
  name: string;
  /** Stroke/fill color passed to the Iconify SVG endpoint. */
  color?: string;
};

export type IconRenderStyles = {
  prefix: string;
  name: string;
  color: string;
};
