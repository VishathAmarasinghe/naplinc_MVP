import { boxOf } from './geometry.ts';
import { stepTimes } from './gestures.ts';
import { elementOf, selectable } from './pick.ts';
import { docOf } from './slides.ts';
import { choose, design, goTo, select, useEditor, useLive } from './store.ts';

/** What the browser tests read. Not there in a production build. */
if (typeof window !== 'undefined' && (import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
  const notices: string[] = [];
  useEditor.subscribe((now, was) => { if (now.notice && now.notice !== was.notice) notices.push(now.notice.text); });
  Object.assign(window, {
    __editor: {
      notices,
      state: useEditor.getState, live: useLive.getState, goTo, select, choose, stepTimes,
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
