/**
 * Strip editor-only chrome from SmartArt SVG exports (Phase A minimal pass).
 */
export function sanitizeSvgEditorChrome(svg: string): string {
  let out = svg;

  // Remove bt-* editor buttons (add/remove nodes).
  out = out.replace(
    /<rect\b[^>]*\bid="bt-[^"]*"[^>]*\/?>\s*/gi,
    ""
  );

  // Hide placeholder zone rects (tx-*, ic-*) — keep geometry, remove visible fill.
  out = out.replace(
    /<rect\b([^>]*\bid="(?:tx|ic)-[^"]*"[^>]*)\/?>/gi,
    (_match, attrs: string) => {
      let next = attrs;
      if (/fill="/i.test(next)) {
        next = next.replace(/fill="[^"]*"/i, 'fill="transparent"');
      } else {
        next += ' fill="transparent"';
      }
      if (/stroke="/i.test(next)) {
        next = next.replace(/stroke="[^"]*"/i, 'stroke="none"');
      }
      return `<rect${next} />`;
    }
  );

  return out;
}
