/** The canvas iframe's policy: no scripts, no network except local images and fonts. */
export const CANVAS_CSP = "default-src 'none'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'unsafe-inline'";

/** The iframe's sandbox: same origin so the app can read and edit its DOM, never scripts. */
export const CANVAS_SANDBOX = 'allow-same-origin';

/** Puts the CSP meta tag first in the rendered document's head. */
export function withCsp(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${CANVAS_CSP}">`;
  return html.replace('<head>', `<head>${meta}`);
}

/** Resolves when the frame's fonts and images have loaded, so the page never shows fallback fonts. */
export async function whenFrameReady(doc: Document): Promise<void> {
  void doc.body?.offsetHeight; // lay out first, so every font the page uses starts loading
  await doc.fonts.ready;
  await Promise.all([...doc.images].map((img) => (img.complete
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
      img.addEventListener('load', () => resolve(), { once: true });
      img.addEventListener('error', () => resolve(), { once: true });
    }))));
}
