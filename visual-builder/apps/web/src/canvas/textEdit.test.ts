// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Design, Operation, Run } from '@vb/schema';
import { renderRuns } from '@vb/renderer';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { CanvasBridge } from './bridge.ts';
import { domToRuns } from './domToRuns.ts';
import { colourWords, commitText, startTextEdit, toggleMark, toggleWordStyle } from './textEdit.ts';
import { initialProjectState, useProject } from '../state/projectStore.ts';

function setup(runs: Run[]) {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.body.innerHTML = `<div data-vb-page="p1"><h1 data-vb-id="n2">${renderRuns(runs)}</h1></div>`;
  return { doc, bridge: new CanvasBridge(doc, 1), el: doc.querySelector<HTMLElement>('[data-vb-id="n2"]')! };
}

/** Selects characters [start, end) of the element's text (single text node per span). */
function selectChars(doc: Document, el: HTMLElement, start: number, end: number) {
  const walker = doc.createTreeWalker(el, 4);
  const range = doc.createRange();
  let pos = 0;
  let n: globalThis.Node | null;
  while ((n = walker.nextNode())) {
    const len = n.textContent!.length;
    if (start >= pos && start <= pos + len) range.setStart(n, start - pos);
    if (end >= pos && end <= pos + len) { range.setEnd(n, end - pos); break; }
    pos += len;
  }
  const sel = doc.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
}

const key = (el: HTMLElement, k: string, shift = false) =>
  el.dispatchEvent(new (el.ownerDocument.defaultView!.KeyboardEvent)('keydown', { key: k, shiftKey: shift, bubbles: true, cancelable: true }));

describe('startTextEdit', () => {
  test('makes the node editable and Enter saves once with the edited runs', () => {
    const { bridge, el } = setup([{ text: 'Hello' }]);
    const onSave = vi.fn();
    const onCancel = vi.fn();
    startTextEdit(bridge, 'n2', onSave, onCancel);
    expect(el.getAttribute('contenteditable')).toBe('true');
    el.querySelector('span')!.textContent = 'Hello world';
    key(el, 'Enter');
    el.dispatchEvent(new FocusEvent('blur'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith([{ text: 'Hello world' }]);
    expect(el.getAttribute('contenteditable')).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });

  test('Escape cancels without saving', () => {
    const { bridge, el } = setup([{ text: 'Hello' }]);
    const onSave = vi.fn();
    const onCancel = vi.fn();
    startTextEdit(bridge, 'n2', onSave, onCancel);
    key(el, 'Escape');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  test('blur saves', () => {
    const { bridge, el } = setup([{ text: 'Hello' }]);
    const onSave = vi.fn();
    startTextEdit(bridge, 'n2', onSave, () => {});
    el.dispatchEvent(new FocusEvent('blur'));
    expect(onSave).toHaveBeenCalledWith([{ text: 'Hello' }]);
  });

  test('Shift+Enter inserts a line break', () => {
    const { doc, bridge, el } = setup([{ text: 'ab' }]);
    const onSave = vi.fn();
    startTextEdit(bridge, 'n2', onSave, () => {});
    selectChars(doc, el, 1, 1);
    key(el, 'Enter', true);
    key(el, 'Enter');
    expect(onSave).toHaveBeenCalledWith([{ text: 'a\nb' }]);
  });

  test('pasted <p><b>Hi</b> there</p> becomes plain text', () => {
    const { doc, bridge, el } = setup([{ text: 'ab' }]);
    const onSave = vi.fn();
    startTextEdit(bridge, 'n2', onSave, () => {});
    selectChars(doc, el, 1, 1);
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { getData: (t: string) => (t === 'text/plain' ? 'Hi there' : '<p><b>Hi</b> there</p>') } });
    el.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
    expect(el.querySelector('p,b')).toBeNull();
    key(el, 'Enter');
    expect(onSave).toHaveBeenCalledWith([{ text: 'aHi thereb' }]);
  });
});

describe('toggleMark', () => {
  test('toggleMark wraps a selected word and unwraps when toggled again', () => {
    const { doc, el } = setup([{ text: 'One key opens' }]);
    el.setAttribute('contenteditable', 'true');
    selectChars(doc, el, 4, 7);
    toggleMark(doc, 'accent');
    expect(domToRuns(el)).toEqual([{ text: 'One ' }, { text: 'key', mark: 'accent' }, { text: ' opens' }]);
    expect(doc.getSelection()!.toString()).toBe('key');
    toggleMark(doc, 'accent');
    expect(domToRuns(el)).toEqual([{ text: 'One key opens' }]);
  });

  test('a partly marked selection gets the mark everywhere; clear removes it', () => {
    const { doc, el } = setup([{ text: 'One ' }, { text: 'key', mark: 'accent' }, { text: ' opens' }]);
    el.setAttribute('contenteditable', 'true');
    selectChars(doc, el, 2, 6);
    toggleMark(doc, 'primary');
    expect(domToRuns(el)).toEqual([{ text: 'On' }, { text: 'e ke', mark: 'primary' }, { text: 'y', mark: 'accent' }, { text: ' opens' }]);
    selectChars(doc, el, 0, 13);
    toggleMark(doc, null);
    expect(domToRuns(el)).toEqual([{ text: 'One key opens' }]);
  });
});

describe('word styles', () => {
  test('bold toggles on the selected word and off again; italic works the same way', () => {
    const { doc, el } = setup([{ text: 'One key opens' }]);
    el.setAttribute('contenteditable', 'true');
    selectChars(doc, el, 4, 7);
    toggleWordStyle(doc, 'bold');
    expect(domToRuns(el)).toEqual([{ text: 'One ' }, { text: 'key', bold: true }, { text: ' opens' }]);
    expect(doc.getSelection()!.toString()).toBe('key');
    toggleWordStyle(doc, 'italic');
    expect(domToRuns(el)).toEqual([{ text: 'One ' }, { text: 'key', bold: true, italic: true }, { text: ' opens' }]);
    toggleWordStyle(doc, 'bold');
    expect(domToRuns(el)).toEqual([{ text: 'One ' }, { text: 'key', italic: true }, { text: ' opens' }]);
  });

  test('a colour on selected words, kept with their highlight; null goes back to the part colour', () => {
    const { doc, el } = setup([{ text: 'One ' }, { text: 'key', mark: 'accent' }, { text: ' opens' }]);
    el.setAttribute('contenteditable', 'true');
    selectChars(doc, el, 4, 13);
    colourWords(doc, '$accent2');
    expect(domToRuns(el)).toEqual([{ text: 'One ' }, { text: 'key', mark: 'accent', color: '$accent2' }, { text: ' opens', color: '$accent2' }]);
    selectChars(doc, el, 0, 13);
    colourWords(doc, null);
    expect(domToRuns(el)).toEqual([{ text: 'One ' }, { text: 'key', mark: 'accent' }, { text: ' opens' }]);
  });
});

describe('commitText', () => {
  let sent: Operation[][];
  beforeEach(() => {
    sent = [];
    useProject.setState({
      ...initialProjectState(),
      design: structuredClone(sampleJson) as unknown as Design,
      applyOps: async (ops: Operation[]) => {
        sent.push(ops);
        return { version: 2, applied: ops, skipped: [], entryId: 'e1' };
      },
    });
  });

  test('save sends one setRuns op for the node', async () => {
    await commitText('n2', [{ text: 'New headline' }]);
    expect(sent).toEqual([[{ op: 'setRuns', id: 'n2', runs: [{ text: 'New headline' }] }]]);
  });

  test('unchanged text sends nothing', async () => {
    await commitText('n2', [{ text: 'One key opens ' }, { text: 'all your doors', mark: 'accent' }]);
    expect(sent).toEqual([]);
  });
});
