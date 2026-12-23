/**
 * Post-processes Agent 2 CSS with a safety patch that enforces:
 * - Grid display and overflow containment on the canvas
 * - container-type: size so cqw/cqh units work inside the canvas
 * - Grid cell containment for all direct canvas children
 *
 * Note: canvas width/height are NOT patched in px — the iframe wrapper
 * (#rnd-canvas .canvas { width: 100%; height: 100% }) has higher CSS specificity
 * and correctly sizes the canvas to the container. Percentage grid-template-rows
 * resolve against the correct canvas height automatically.
 *
 * justify-content is intentionally NOT overridden globally — the hero zone
 * is allowed to use flex-end (editorial push-to-bottom) while body zones
 * use flex-start (guided by the prompt).
 */
export function normalizeDesignCanvasCss(
  css: string,
  _widthPx: number,
  _heightPx: number
): string {
  const patch = `
/* naplinc: ensure canvas is a grid with container query support */
.canvas {
  display: grid !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
  container-type: size !important;
}

/* naplinc: grid containment — every direct child stays within its allocated row */
.canvas > * {
  min-height: 0 !important;
  min-width: 0 !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
}

/* naplinc: interior layouts stay within their zone cell */
.canvas > * > * {
  min-height: 0;
  box-sizing: border-box;
}`.trim();

  return css.includes("naplinc: ensure canvas is a grid")
    ? css
    : `${css.trim()}\n\n${patch}`;
}
