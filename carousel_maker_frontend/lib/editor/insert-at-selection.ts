import { toRichHtml } from '@/lib/editor/slide-text';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';
import { useEditorStore } from '@/store/editor-store';

let savedRange: Range | null = null;

function orderEditableNodes(nodes: NodeListOf<HTMLElement>): HTMLElement[] {
  const list = Array.from(nodes);
  const canvas = list.filter((n) => n.dataset.slideTextVariant === 'canvas');
  if (canvas.length > 0) return canvas;
  return list;
}

function mirrorFieldHtmlToAllTargets(
  slideId: string,
  field: string,
  html: string
): void {
  const richHtml = toRichHtml(html);
  document
    .querySelectorAll<HTMLElement>(
      `[data-slide-id="${slideId}"][data-slide-text-field="${field}"]`
    )
    .forEach((node) => {
      if (node.innerHTML !== richHtml) {
        node.innerHTML = richHtml;
      }
    });
}

function getActiveTextTarget() {
  const { focused, pinnedTarget, insertPickerOpen } =
    useSlideTextEditStore.getState();
  if (insertPickerOpen && pinnedTarget) return pinnedTarget;
  return focused;
}

export function saveTextSelection(): void {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  savedRange = selection.getRangeAt(0).cloneRange();
}

export function restoreTextSelection(): boolean {
  if (!savedRange) return false;
  const selection = window.getSelection();
  if (!selection) return false;
  selection.removeAllRanges();
  selection.addRange(savedRange);
  return true;
}

export function getFocusedEditableElement(): HTMLElement | null {
  const target = getActiveTextTarget();
  if (!target) return null;

  const nodes = orderEditableNodes(
    document.querySelectorAll<HTMLElement>(
      `[data-slide-id="${target.slideId}"][data-slide-text-field="${target.field}"]`
    )
  );

  const selection = window.getSelection();
  if (selection) {
    for (const node of nodes) {
      if (node.contains(selection.anchorNode)) return node;
    }
  }

  const active = document.activeElement;
  for (const node of nodes) {
    if (node === active || node.contains(active)) return node;
  }

  return nodes[0] ?? null;
}

export function syncFocusedFieldFromDom(): void {
  const target = getActiveTextTarget();
  const el = getFocusedEditableElement();
  if (!target || !el) return;

  const html = el.innerHTML;
  useEditorStore.getState().updateSlideField(target.slideId, target.field, html);
  mirrorFieldHtmlToAllTargets(target.slideId, target.field, html);
  el.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

export function insertTextAtSelection(text: string): boolean {
  const el = getFocusedEditableElement();
  if (!el) return false;

  el.focus();
  restoreTextSelection();

  if (document.execCommand('insertText', false, text)) {
    syncFocusedFieldFromDom();
    saveTextSelection();
    return true;
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    el.appendChild(document.createTextNode(text));
    syncFocusedFieldFromDom();
    saveTextSelection();
    return true;
  }

  const range = selection.getRangeAt(0);
  range.deleteContents();
  range.insertNode(document.createTextNode(text));
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
  syncFocusedFieldFromDom();
  return true;
}

export function insertHtmlAtSelection(html: string): boolean {
  const el = getFocusedEditableElement();
  if (!el) return false;

  el.focus();
  restoreTextSelection();

  if (document.execCommand('insertHTML', false, html)) {
    syncFocusedFieldFromDom();
    saveTextSelection();
    return true;
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    el.insertAdjacentHTML('beforeend', html);
    syncFocusedFieldFromDom();
    return true;
  }

  const range = selection.getRangeAt(0);
  range.deleteContents();
  const fragment = range.createContextualFragment(html);
  range.insertNode(fragment);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
  syncFocusedFieldFromDom();
  return true;
}
