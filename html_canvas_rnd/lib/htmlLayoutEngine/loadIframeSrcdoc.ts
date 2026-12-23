/**
 * Loads srcdoc into an iframe and waits for that navigation to finish.
 * Appends the iframe only after srcdoc is assigned to avoid resolving on about:blank.
 */
export function loadIframeSrcdoc(
  iframe: HTMLIFrameElement,
  srcdoc: string
): Promise<Document> {
  return new Promise((resolve, reject) => {
    const onLoad = () => {
      cleanup();
      const doc = iframe.contentDocument;
      if (!doc) {
        reject(new Error("Iframe contentDocument is unavailable after load"));
        return;
      }
      resolve(doc);
    };

    const onError = () => {
      cleanup();
      reject(new Error("Iframe failed to load srcdoc"));
    };

    const cleanup = () => {
      iframe.removeEventListener("load", onLoad);
      iframe.removeEventListener("error", onError);
    };

    iframe.addEventListener("load", onLoad);
    iframe.addEventListener("error", onError);
    iframe.srcdoc = srcdoc;

    if (!iframe.isConnected) {
      document.body.appendChild(iframe);
    }
  });
}
