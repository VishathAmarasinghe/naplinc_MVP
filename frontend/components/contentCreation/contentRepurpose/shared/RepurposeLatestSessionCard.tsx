'use client';

import * as React from 'react';
import { Box } from '@mui/material';
import {
  deleteContentRepurposeSession,
  getContentRepurposeSessionOverview,
} from '@/services/contentRepurposeApi';
import type { ContentRepurposeSessionOverviewItem } from '@/services/contentRepurposeApi';
import { consumeContentRepurposeOverviewStream } from '@/services/contentRepurposeStream';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';
import {
  applyWorkspaceEventToOverview,
  buildRepurposeHistory,
  pickLatestRepurposeSession,
  removeSessionFromOverview,
} from './repurposeSessionOverview';
import { RepurposeHistoryTrigger, RepurposeSessionHistoryDrawer } from './RepurposeSessionHistoryDrawer';
import { RepurposeSessionRow } from './repurposeSessionRow';

export type RepurposeLatestSessionCardProps = {
  workspaceId: string | undefined;
  sourceType: 'documents' | 'web' | 'notes';
  onOpenSession: (sessionId: string, status: string) => void;
  currentSessionId?: string | null;
  onSessionDeleted?: (sessionId: string) => void;
};

export function RepurposeLatestSessionCard({
  workspaceId,
  sourceType,
  onOpenSession,
  currentSessionId,
  onSessionDeleted,
}: RepurposeLatestSessionCardProps) {
  const [overview, setOverview] = React.useState<{
    analyzing: ContentRepurposeSessionOverviewItem[];
    recentlyCompleted: ContentRepurposeSessionOverviewItem[];
  }>({ analyzing: [], recentlyCompleted: [] });
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [deletingSessionId, setDeletingSessionId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!workspaceId) return;

    let cancelled = false;
    const abort = new AbortController();

    void (async () => {
      try {
        const data = await getContentRepurposeSessionOverview(workspaceId, sourceType);
        if (cancelled) return;
        setOverview({
          analyzing: data.analyzing,
          recentlyCompleted: data.recentlyCompleted,
        });
      } catch {
        /* non-blocking */
      }

      try {
        await consumeContentRepurposeOverviewStream(
          workspaceId,
          sourceType,
          (evt) => {
            if (cancelled || evt.type === 'overview_snapshot') return;
            setOverview((prev) =>
              applyWorkspaceEventToOverview(
                prev.analyzing,
                prev.recentlyCompleted,
                evt,
                sourceType
              )
            );
          },
          { signal: abort.signal }
        );
      } catch {
        /* closed on unmount */
      }
    })();

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [workspaceId, sourceType]);

  const handleDeleteSession = React.useCallback(
    async (sessionId: string) => {
      if (!workspaceId) {
        emitToast('Select a workspace before deleting a session.', 'warning');
        return;
      }
      setDeletingSessionId(sessionId);
      try {
        await deleteContentRepurposeSession(workspaceId, sessionId);
        setOverview((prev) => removeSessionFromOverview(prev.analyzing, prev.recentlyCompleted, sessionId));
        onSessionDeleted?.(sessionId);
        emitToast('Analysis deleted.', 'success');
      } catch (e: unknown) {
        emitToast(APIService.getErrorMessage(e), 'error');
        throw e;
      } finally {
        setDeletingSessionId(null);
      }
    },
    [onSessionDeleted, workspaceId]
  );

  const latest = pickLatestRepurposeSession(overview.analyzing, overview.recentlyCompleted);
  const history = buildRepurposeHistory(
    overview.analyzing,
    overview.recentlyCompleted,
    latest?.id ?? null
  ).filter((s) => s.id !== currentSessionId);

  const showLatest = latest && latest.id !== currentSessionId;

  if (!showLatest && history.length === 0) {
    return null;
  }

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'stretch',
          gap: 1,
          mb: 0.5,
          justifyContent: showLatest ? 'flex-start' : 'flex-end',
        }}
      >
        {showLatest && (
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <RepurposeSessionRow
              session={latest}
              sourceType={sourceType}
              bordered
              onOpen={() => onOpenSession(latest.id, latest.status)}
            />
          </Box>
        )}

        {history.length > 0 && (
          <RepurposeHistoryTrigger
            count={history.length}
            onClick={() => setHistoryOpen(true)}
          />
        )}
      </Box>

      <RepurposeSessionHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sourceType={sourceType}
        sessions={history}
        onOpenSession={onOpenSession}
        onDeleteSession={handleDeleteSession}
        deletingSessionId={deletingSessionId}
      />
    </>
  );
}
