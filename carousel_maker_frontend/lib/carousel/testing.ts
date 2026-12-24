'use client';

import { boxOf } from './geometry';
import { stepTimes } from './gestures';
import { elementOf, selectable } from './pick';
import { useReading } from './reading';
import { docOf } from './slides';
import { choose, design, goTo, select, useCarousel, useLive } from './store';

/** What the browser tests read. Not there in a production build. */
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  Object.assign(window, {
    __carousel: {
      state: useCarousel.getState, live: useLive.getState, goTo, select, choose, stepTimes, reading: useReading.getState,
      ids: (pageId: string) => { const [d, doc] = [design(), docOf(pageId)]; return d && doc ? selectable(d, pageId, doc) : []; },
      boxes: (pageId: string) => {
        const doc = docOf(pageId);
        if (!doc) return {};
        return Object.fromEntries(Array.from(doc.querySelectorAll('[data-vb-id]')).filter((el) => !el.closest('defs')).map((el) => { const b = boxOf(el); return [el.getAttribute('data-vb-id'), [b.x, b.y, b.w, b.h]]; }));
      },
      element: (pageId: string, id: string) => { const doc = docOf(pageId); return doc && elementOf(doc, id); },
    },
  });
}
