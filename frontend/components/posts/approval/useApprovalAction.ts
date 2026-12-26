'use client';

import * as React from 'react';
import { APIService } from '@/services/api';
import { conflictPost, type PostDetail } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';

const CHANGED = 'naplinc-approvals-changed';
/** Tells the sidebar that the number of waiting posts may be another one. */
export const announceApprovalChange = () => window.dispatchEvent(new Event(CHANGED));
export function onApprovalChange(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

/**
 * Runs one of the approval buttons, one at a time, and shows the post it answers. When someone was
 * faster, the newest post is shown and nothing else happens. True unless it can be tried again.
 */
export function useApprovalAction(onPost: (post: PostDetail) => void) {
  const [busy, setBusy] = React.useState(false);
  const running = React.useRef(false);

  const run = async (send: () => Promise<PostDetail>, message: string | null): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      onPost(await send());
      announceApprovalChange();
      if (message) emitToast(message, 'success');
      return true;
    } catch (error) {
      const present = conflictPost(error);
      if (present) {
        onPost(present);
        announceApprovalChange();
        emitToast('The post was changed or answered in the meantime. This is how it is now.', 'warning');
        return true;
      }
      emitToast(APIService.getErrorMessage(error), 'error');
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}
