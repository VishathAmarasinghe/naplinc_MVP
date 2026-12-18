// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { apply, findNode } from '@vb/ops';
import type { Design, Operation } from '@vb/schema';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { CanvasBridge } from './bridge.ts';
import { usePreviewStore } from './usePreview.ts';
import { initialProjectState, useProject } from '../state/projectStore.ts';

const sample = (): Design => structuredClone(sampleJson) as unknown as Design;

function frameDoc(html: string): Document {
  const doc = document.implementation.createHTMLDocument('frame');
  doc.body.innerHTML = html;
  return doc;
}

describe('CanvasBridge', () => {
  const html = `<div data-vb-page="p1"><div data-vb-id="n1">
      <h1 data-vb-id="n2" data-name="Headline"><span>One key </span><span data-mark="accent">opens</span></h1>
      <div data-vb-id="n3" data-block="timeline"><div data-vb-item="i20"><b data-vb-field="items.0.title">Research</b></div></div>
    </div></div>`;

  test('nodeIdAt returns the closest data-vb-id and item id', () => {
    const doc = frameDoc(html);
    const b = new CanvasBridge(doc, 1);
    const run = doc.querySelector('[data-mark]')!;
    expect(b.nodeIdAt(run)).toEqual({ nodeId: 'n2' });
    expect(b.nodeIdAt(run.firstChild)).toEqual({ nodeId: 'n2' }); // text node
    expect(b.nodeIdAt(doc.querySelector('[data-vb-field]'))).toEqual({ nodeId: 'n3', itemId: 'i20' });
    expect(b.nodeIdAt(doc.body)).toBeNull();
    expect(b.nodeIdAt(null)).toBeNull();
  });

  test('element finds a node by id', () => {
    const doc = frameDoc(html);
    const b = new CanvasBridge(doc, 1);
    expect(b.element('n2')?.tagName).toBe('H1');
    expect(b.element('n99')).toBeNull();
  });

  test('toPagePoint divides by scale and subtracts iframe offset', () => {
    const b = new CanvasBridge(frameDoc(html), 0.5);
    const iframeRect = { left: 100, top: 50, x: 100, y: 50, width: 540, height: 675, right: 640, bottom: 725 } as DOMRect;
    expect(b.toPagePoint(300, 250, iframeRect)).toEqual({ x: 400, y: 400 });
  });

  test('on adds a listener and returns its remover', () => {
    const doc = frameDoc(html);
    const b = new CanvasBridge(doc, 1);
    const fn = vi.fn();
    const off = b.on('click', fn);
    doc.querySelector('h1')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    off();
    doc.querySelector('h1')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('usePreview', () => {
  let sent: { ops: Operation[]; label?: string }[];

  beforeEach(() => {
    sent = [];
    useProject.setState({
      ...initialProjectState(),
      meta: { id: 'post-abc123', name: 'Post', createdAt: '2026-12-18T00:00:00.000Z', head: 1, latest: 1, undo: [], redo: [] },
      design: sample(),
      applyOps: async (ops: Operation[], label?: string) => {
        sent.push({ ops, ...(label ? { label } : {}) });
        return { version: 2, applied: ops, skipped: [], entryId: 'e1' };
      },
    });
    usePreviewStore.getState().cancel();
  });
  afterEach(() => usePreviewStore.getState().cancel());

  const zoom = (z: number): Operation => ({ op: 'set', id: 'n4', path: 'zoom', value: z });
  const focus: Operation = { op: 'set', id: 'n4', path: 'focus', value: { x: 0.2, y: 0.4 } };

  test('preview applies ops locally to a copy of the design', () => {
    usePreviewStore.getState().preview([zoom(2)]);
    const p = usePreviewStore.getState().previewDesign!;
    expect((p.pages[0]!.root.children![2] as { zoom: number }).zoom).toBe(2);
    expect((useProject.getState().design!.pages[0]!.root.children![2] as { zoom: number }).zoom).toBe(1.2);
  });

  test('preview twice then commit sends one batch with both ops', async () => {
    usePreviewStore.getState().preview([zoom(2)]);
    usePreviewStore.getState().preview([focus]);
    await usePreviewStore.getState().commit('Crop');
    expect(sent).toEqual([{ ops: [zoom(2), focus], label: 'Crop' }]);
    expect(usePreviewStore.getState().previewDesign).toBeNull();
  });

  test('repeated previews of the same path keep only the latest value', async () => {
    usePreviewStore.getState().preview([zoom(1.5)]);
    usePreviewStore.getState().preview([zoom(2)]);
    usePreviewStore.getState().preview([zoom(2.5)]);
    await usePreviewStore.getState().commit();
    expect(sent).toEqual([{ ops: [zoom(2.5)] }]);
  });

  test('repeated token previews keep only the latest value per token', async () => {
    usePreviewStore.getState().preview([{ op: 'setToken', name: 'accent', value: '#111111' }]);
    usePreviewStore.getState().preview([{ op: 'setToken', name: 'accent', value: '#00AA88' }]);
    expect(usePreviewStore.getState().previewDesign!.tokens['accent-dark']).toBe('#008066');
    await usePreviewStore.getState().commit();
    expect(sent).toEqual([{ ops: [{ op: 'setToken', name: 'accent', value: '#00AA88' }] }]);
  });

  test('cancel restores the committed design', async () => {
    usePreviewStore.getState().preview([zoom(2)]);
    usePreviewStore.getState().cancel();
    expect(usePreviewStore.getState().previewDesign).toBeNull();
    await usePreviewStore.getState().commit();
    expect(sent).toEqual([]);
  });

  test('a cancel during a slider drag (page switch) drops the rest of that drag', async () => {
    usePreviewStore.getState().preview([zoom(2)]);
    usePreviewStore.getState().cancel({ untilCommit: true });
    usePreviewStore.getState().preview([zoom(2.5)]); // the slider keeps moving
    expect(usePreviewStore.getState().previewDesign).toBeNull();
    await usePreviewStore.getState().commit(); // released
    expect(sent).toEqual([]);
    usePreviewStore.getState().preview([zoom(3)]); // a new drag works again
    await usePreviewStore.getState().commit();
    expect(sent).toEqual([{ ops: [zoom(3)] }]);
  });

  test('a second gesture that starts while the first commit is in flight is still sent', async () => {
    let release!: () => void;
    useProject.setState({
      applyOps: async (ops: Operation[]) => {
        sent.push({ ops });
        await new Promise<void>((r) => { release = r; });
        useProject.setState({ design: { ...useProject.getState().design!, version: useProject.getState().design!.version + 1 } });
        return { version: 2, applied: ops, skipped: [], entryId: 'e1' };
      },
    });
    usePreviewStore.getState().preview([zoom(2)]);
    const first = usePreviewStore.getState().commit();
    usePreviewStore.getState().preview([zoom(2.5)]);
    release();
    await first;
    expect(usePreviewStore.getState().previewDesign).not.toBeNull(); // the second gesture's preview stays
    const second = usePreviewStore.getState().commit();
    release();
    await second;
    expect(sent).toEqual([{ ops: [zoom(2)] }, { ops: [zoom(2.5)] }]);
  });

  test('while a later commit is still saving, the preview keeps its value after an earlier one lands', async () => {
    const releases: (() => void)[] = [];
    useProject.setState({
      applyOps: async (ops: Operation[]) => {
        sent.push({ ops });
        await new Promise<void>((r) => releases.push(r));
        const d = useProject.getState().design!;
        useProject.setState({ design: apply(d, ops, { author: 'user' }).design });
        return { version: 2, applied: ops, skipped: [], entryId: 'e1' };
      },
    });
    const shownZoom = () => (findNode(usePreviewStore.getState().previewDesign ?? useProject.getState().design!, 'n4')!.node as { zoom: number }).zoom;
    usePreviewStore.getState().preview([zoom(2)]);
    const first = usePreviewStore.getState().commit();
    usePreviewStore.getState().preview([zoom(2.5)]);
    const second = usePreviewStore.getState().commit();
    releases[0]!();
    await first;
    expect(shownZoom()).toBe(2.5); // not the 2 the first commit saved
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[1]!();
    await second;
    expect(shownZoom()).toBe(2.5);
    expect(usePreviewStore.getState().previewDesign).toBeNull();
  });

  test('commit after the project changed sends nothing', async () => {
    usePreviewStore.getState().preview([zoom(2)]);
    useProject.setState({ meta: { ...useProject.getState().meta!, id: 'other-xyz789' } });
    await usePreviewStore.getState().commit();
    expect(sent).toEqual([]);
    expect(usePreviewStore.getState().previewDesign).toBeNull();
  });
});
