import { useEffect } from 'react';
import { measurePage } from '@vb/measure/dom';
import { fitIssues, runLayoutChecks } from '@vb/checks';
import { checkId, type PageMeasurement } from '@vb/schema';
import { usePreviewStore } from '../canvas/usePreview.ts';
import { useProject } from '../state/projectStore.ts';
import { useChecks } from './checksStore.ts';

/** Measures the shown frame and runs the layout checks after every redraw (committed or preview). */
export function useLiveChecks(pageId: string, doc: Document | null): void {
  useEffect(() => {
    if (!doc) return;
    let live = true;
    const run = () => {
      const design = usePreviewStore.getState().previewDesign ?? useProject.getState().design;
      const brand = useProject.getState().brand;
      if (!live || !design || !brand || !doc.defaultView) return;
      const m = measurePage(pageId, doc) as PageMeasurement;
      const items = runLayoutChecks(design, pageId, m, brand);
      let lastMs = useChecks.getState().lastMs;
      if (performance.getEntriesByName('vb:redraw-start', 'mark').length) {
        lastMs = performance.measure('vb:edit-to-checks', 'vb:redraw-start').duration;
        performance.clearMarks('vb:redraw-start');
      }
      useChecks.getState().set({ pageId, items, fitIds: fitIssues(m).map(checkId), lastMs, fontsReady: m.fontsReady });
    };
    run();
    // Measure again once late fonts arrive: text sizes change with them.
    if (doc.fonts && doc.fonts.status !== 'loaded') void doc.fonts.ready.then(run);
    return () => {
      live = false;
    };
  }, [pageId, doc]);
}
