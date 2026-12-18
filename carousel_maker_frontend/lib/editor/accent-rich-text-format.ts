import { getFocusedEditableElement } from '@/lib/editor/insert-at-selection';

export const SLIDE_ACCENT_TEXT_CLASS = 'slide-accent-text';
export const SLIDE_ACCENT_HIGHLIGHT_CLASS = 'slide-accent-highlight';

function getEditableRoot(): HTMLElement | null {
  return getFocusedEditableElement();
}

function findFormatSpan(
  node: Node,
  className: string,
  root: HTMLElement
): HTMLElement | null {
  let current: Node | null = node;
  while (current && current !== root) {
    if (
      current instanceof HTMLElement &&
      current.classList.contains(className)
    ) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

function unwrapElement(el: HTMLElement): void {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function wrapRangeWithClass(range: Range, className: string): HTMLElement | null {
  if (range.collapsed) return null;

  const span = document.createElement('span');
  span.className = className;
  const fragment = range.extractContents();
  span.appendChild(fragment);
  range.insertNode(span);

  const selection = window.getSelection();
  if (selection) {
    selection.removeAllRanges();
    const next = document.createRange();
    next.selectNodeContents(span);
    selection.addRange(next);
  }

  return span;
}

function toggleFormatClass(className: string): boolean {
  const root = getEditableRoot();
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0) return false;

  const range = selection.getRangeAt(0);
  const existing = findFormatSpan(
    range.commonAncestorContainer,
    className,
    root
  );

  if (existing) {
    unwrapElement(existing);
    return false;
  }

  if (range.collapsed) return false;

  wrapRangeWithClass(range, className);
  return true;
}

export function toggleSlideAccentText(): boolean {
  return toggleFormatClass(SLIDE_ACCENT_TEXT_CLASS);
}

export function toggleSlideAccentHighlight(): boolean {
  return toggleFormatClass(SLIDE_ACCENT_HIGHLIGHT_CLASS);
}

export function querySlideAccentTextActive(): boolean {
  const root = getEditableRoot();
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0) return false;

  return Boolean(
    findFormatSpan(selection.getRangeAt(0).commonAncestorContainer, SLIDE_ACCENT_TEXT_CLASS, root)
  );
}

export function querySlideAccentHighlightActive(): boolean {
  const root = getEditableRoot();
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0) return false;

  return Boolean(
    findFormatSpan(
      selection.getRangeAt(0).commonAncestorContainer,
      SLIDE_ACCENT_HIGHLIGHT_CLASS,
      root
    )
  );
}
