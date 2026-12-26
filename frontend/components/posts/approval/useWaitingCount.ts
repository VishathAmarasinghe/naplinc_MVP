'use client';

import * as React from 'react';
import { postsService } from '@/services/postsService';
import { onApprovalChange } from './useApprovalAction';

const REFRESH_MS = 60_000;

/** How many posts of this workspace wait for this person, kept fresh while the window is visible. */
export function useWaitingCount(workspaceId: string | null): number {
  const [known, setKnown] = React.useState<{ workspaceId: string; count: number } | null>(null);

  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      postsService.waiting(workspaceId).then(
        ({ count }) => !cancelled && setKnown({ workspaceId, count }),
        () => {}, // The next round tries again
      );
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const stopListening = onApprovalChange(refresh);
    window.addEventListener('focus', refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      stopListening();
      window.removeEventListener('focus', refresh);
    };
  }, [workspaceId]);

  return known && known.workspaceId === workspaceId ? known.count : 0;
}
