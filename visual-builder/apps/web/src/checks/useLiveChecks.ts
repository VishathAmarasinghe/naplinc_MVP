import { useEffect } from 'react';
import { measurePage } from '@vb/measure/dom';
import { fitIssues, runLayoutChecks } from '@vb/checks';
import { checkId, type PageMeasurement } from '@vb/schema';
import { docOf } from '../editor/slides.ts';
import { useEditor, useLive } from '../editor/store.ts';
import { useChecks } from './checksStore.ts';

/** Measures the page on the canvas and runs the layout checks each time it was drawn again; not while a part is held. */
export function useLiveChecks(pageId: string): void {
  useEffect(() => {
    let tick = 0;
    const run = () => {
      const doc = docOf(pageId);
      const { view, loaded } = useEditor.getState();
      if (!doc?.defaultView || !view || !loaded || useLive.getState().busy || !view.design.pages.some((p) => p.id === pageId)) return;
      const m = measurePage(pageId, doc) as PageMeasurement;
      const items = runLayoutChecks(view.design, pageId, m, loaded.brand);
      let lastMs = useChecks.getState().lastMs;
      if (performance.getEntriesByName('vb:redraw-start', 'mark').length) {
        lastMs = performance.measure('vb:edit-to-checks', 'vb:redraw-start').duration;
        performance.clearMarks('vb:redraw-start');
      }
      useChecks.getState().set({ pageId, items, fitIds: fitIssues(m).map(checkId), lastMs, fontsReady: m.fontsReady });
    };
    const soon = () => { cancelAnimationFrame(tick); tick = requestAnimationFrame(run); };
    soon();
    const stop = useLive.subscribe((now, was) => { if (now.drawn !== was.drawn) soon(); });
    return () => { stop(); cancelAnimationFrame(tick); };
  }, [pageId]);
}
