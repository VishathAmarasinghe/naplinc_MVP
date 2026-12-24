/** Brings a drawn slide to its new state by changing only what differs: no reload, no flicker, pictures and fonts stay. */

const KEEP = 'contenteditable';

export function syncAttributes(old: Element, next: Element): void {
  for (const { name } of Array.from(old.attributes)) if (name !== KEEP && !next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of Array.from(next.attributes)) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
}

const keyOf = (n: Node): string => {
  if (n.nodeType !== 1) return `#${n.nodeType}`;
  const e = n as Element;
  return `${e.tagName}|${e.getAttribute('data-vb-id') ?? e.getAttribute('data-vb-bg') ?? ''}`;
};

export function morph(old: Node, next: Node): void {
  if (old.isEqualNode(next)) return;
  if (old.nodeType !== 1) { if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue; return; }
  syncAttributes(old as Element, next as Element);
  if (!(old as Element).hasAttribute(KEEP)) morphChildren(old, next); // the words being typed belong to the user
}

function morphChildren(old: Node, next: Node): void {
  const waiting = new Map<string, Node[]>();
  for (const c of Array.from(old.childNodes)) {
    const k = keyOf(c);
    const list = waiting.get(k);
    if (list) list.push(c); else waiting.set(k, [c]);
  }
  let at: Node | null = old.firstChild;
  for (const want of Array.from(next.childNodes)) {
    const have = waiting.get(keyOf(want))?.shift();
    if (!have) { old.insertBefore(old.ownerDocument!.importNode(want, true), at); continue; }
    if (have === at) at = at.nextSibling; else old.insertBefore(have, at);
    morph(have, want);
  }
  for (const left of waiting.values()) for (const n of left) old.removeChild(n);
}

/** `html`: a whole slide document from the renderer. */
export function morphPage(doc: Document, html: string): void {
  const next = new DOMParser().parseFromString(html, 'text/html');
  const style = doc.head.querySelector('style');
  const wanted = next.head.querySelector('style');
  if (style && wanted && style.textContent !== wanted.textContent) style.textContent = wanted.textContent;
  const page = doc.querySelector('[data-vb-page]');
  const nextPage = next.querySelector('[data-vb-page]');
  if (page && nextPage) morph(page, nextPage);
}
