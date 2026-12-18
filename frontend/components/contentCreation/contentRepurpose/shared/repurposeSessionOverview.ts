import type { ContentRepurposeSessionOverviewItem } from '@/services/contentRepurposeApi';

export function pickLatestRepurposeSession(
  analyzing: ContentRepurposeSessionOverviewItem[],
  recentlyCompleted: ContentRepurposeSessionOverviewItem[]
): ContentRepurposeSessionOverviewItem | null {
  const merged = [...analyzing, ...recentlyCompleted];
  if (!merged.length) return null;
  return merged.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  )[0]!;
}

export function buildRepurposeHistory(
  analyzing: ContentRepurposeSessionOverviewItem[],
  recentlyCompleted: ContentRepurposeSessionOverviewItem[],
  latestId: string | null
): ContentRepurposeSessionOverviewItem[] {
  const seen = new Set<string>();
  const items: ContentRepurposeSessionOverviewItem[] = [];
  for (const s of [...analyzing, ...recentlyCompleted]) {
    if (s.id === latestId || seen.has(s.id)) continue;
    seen.add(s.id);
    items.push(s);
  }
  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function applyWorkspaceEventToOverview(
  analyzing: ContentRepurposeSessionOverviewItem[],
  recentlyCompleted: ContentRepurposeSessionOverviewItem[],
  evt: import('@/services/contentRepurposeStream').ContentRepurposeOverviewStreamEvent,
  sourceType: 'documents' | 'web' | 'notes'
): {
  analyzing: ContentRepurposeSessionOverviewItem[];
  recentlyCompleted: ContentRepurposeSessionOverviewItem[];
} {
  if (evt.type === 'session_analyzing' && evt.sourceType === sourceType) {
    const next = analyzing.filter((s) => s.id !== evt.sessionId);
    next.unshift({
      id: evt.sessionId,
      sourceType: evt.sourceType,
      status: 'ANALYZING',
      analysisStep: evt.analysisStep,
      fileCount: 0,
      label: evt.label,
      previewUrl: evt.previewUrl ?? null,
      previewLabel: evt.previewLabel ?? null,
      updatedAt: new Date().toISOString(),
      queueActive: true,
    });
    return { analyzing: next, recentlyCompleted };
  }

  if (evt.type === 'session_step') {
    return {
      analyzing: analyzing.map((s) =>
        s.id === evt.sessionId
          ? { ...s, analysisStep: evt.analysisStep, queueActive: true, updatedAt: new Date().toISOString() }
          : s
      ),
      recentlyCompleted,
    };
  }

  if (evt.type === 'session_ready') {
    const match = analyzing.find((s) => s.id === evt.sessionId);
    const without = analyzing.filter((s) => s.id !== evt.sessionId);
    if (!match) {
      return { analyzing: without, recentlyCompleted };
    }
    const done: ContentRepurposeSessionOverviewItem = {
      ...match,
      status: 'READY',
      analysisStep: null,
      queueActive: false,
      updatedAt: new Date().toISOString(),
    };
    const completed = [
      done,
      ...recentlyCompleted.filter((s) => s.id !== evt.sessionId),
    ].slice(0, 8);
    return { analyzing: without, recentlyCompleted: completed };
  }

  if (evt.type === 'session_failed') {
    return {
      analyzing: analyzing.filter((s) => s.id !== evt.sessionId),
      recentlyCompleted,
    };
  }

  return { analyzing, recentlyCompleted };
}

export function removeSessionFromOverview(
  analyzing: ContentRepurposeSessionOverviewItem[],
  recentlyCompleted: ContentRepurposeSessionOverviewItem[],
  sessionId: string
): {
  analyzing: ContentRepurposeSessionOverviewItem[];
  recentlyCompleted: ContentRepurposeSessionOverviewItem[];
} {
  return {
    analyzing: analyzing.filter((s) => s.id !== sessionId),
    recentlyCompleted: recentlyCompleted.filter((s) => s.id !== sessionId),
  };
}
