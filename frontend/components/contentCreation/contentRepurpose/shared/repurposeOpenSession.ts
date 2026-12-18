'use client';

import { getContentRepurposeSession } from '@/services/contentRepurposeApi';
import type { ContentRepurposeSessionDTO } from '@/services/contentRepurposeTypes';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';

export type RepurposeSessionRouter = {
  replace: (href: string, options?: { scroll?: boolean }) => void;
};

export type OpenRepurposeSessionParams = {
  workspaceId: string | undefined;
  sessionId: string;
  pathname: string;
  searchParams: URLSearchParams;
  router: RepurposeSessionRouter;
  sessionQueryParam: string;
  applySessionDto: (dto: ContentRepurposeSessionDTO) => void;
  onReady: (dto: ContentRepurposeSessionDTO) => void;
  onAnalyzing: (dto: ContentRepurposeSessionDTO, sessionId: string) => void;
  onFailed: (dto: ContentRepurposeSessionDTO) => void;
};

/** Sync URL and load session immediately (works even when ?session= is already set). */
export async function openRepurposeSession(params: OpenRepurposeSessionParams): Promise<void> {
  const {
    workspaceId,
    sessionId,
    pathname,
    searchParams,
    router,
    sessionQueryParam,
    applySessionDto,
    onReady,
    onAnalyzing,
    onFailed,
  } = params;

  const next = new URLSearchParams(searchParams.toString());
  next.set(sessionQueryParam, sessionId);
  router.replace(`${pathname}?${next.toString()}`, { scroll: false });

  if (!workspaceId) {
    emitToast('Select a workspace before opening a session.', 'warning');
    return;
  }

  try {
    const dto = await getContentRepurposeSession(workspaceId, sessionId);
    applySessionDto(dto);

    if (dto.status === 'READY' && dto.understanding) {
      onReady(dto);
      return;
    }

    if (dto.status === 'READY') {
      emitToast(
        'This session finished without intelligence data. Start a new analysis.',
        'warning'
      );
      return;
    }

    if (dto.status === 'ANALYZING') {
      onAnalyzing(dto, sessionId);
      return;
    }

    if (dto.status === 'FAILED') {
      onFailed(dto);
    }
  } catch (e: unknown) {
    emitToast(APIService.getErrorMessage(e), 'error');
  }
}
