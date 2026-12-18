import { API_CONFIG } from '@/config/api.config';

const baseUrl = () => API_CONFIG.BASE_URL.replace(/\/$/, '');

export type ApiContentPlanRow = Record<string, unknown>;
export type WorkspaceUploadAsset = {
  id: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number | null;
  height?: number | null;
  createdAt?: string;
};
export type ContentPlanStatusUpdateValue = 'draft' | 'in_review' | 'approved' | 'archived';
export type ManualContentPlanPostType = 'text' | 'carousel' | 'question';
export type ManualContentPlanPostInput = {
  title: string;
  type: ManualContentPlanPostType;
  angle?: string;
  goal?: string;
  hook?: string;
  cta?: string;
  why_this_format?: string;
  description?: string;
  [key: string]: unknown;
};

export type CreateContentPlanRequest = {
  topic: string;
  goal: string;
  postCount: number;
  audiences?: string[];
  audienceNotes?: string;
};

export type CreatedContentPlan = {
  id: string;
  topic: string;
  goal: string;
  postCount: number;
  createdAt: string;
};

/**
 * POST /workspaces/:workspaceId/content-plans
 */
export async function createContentPlan(
  workspaceId: string,
  body: CreateContentPlanRequest
): Promise<CreatedContentPlan> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep text */
    }
    throw new Error(message || `Failed to create plan (${res.status})`);
  }

  const data = (await res.json()) as { plan: CreatedContentPlan };
  return data.plan;
}

/**
 * POST /workspaces/:workspaceId/uploads (multipart field: file)
 */
export async function uploadWorkspaceAssetFile(workspaceId: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/uploads`,
    {
      method: 'POST',
      credentials: 'include',
      body: form,
    }
  );

  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep text */
    }
    throw new Error(message || `Upload failed (${res.status})`);
  }

  const data = (await res.json()) as { asset: { id: string } };
  return data.asset.id;
}

/**
 * GET /workspaces/:workspaceId/uploads
 */
export async function listWorkspaceUploads(
  workspaceId: string,
  params?: { limit?: number; cursor?: string }
): Promise<{ items: WorkspaceUploadAsset[]; nextCursor: string | null }> {
  const q = new URLSearchParams();
  if (params?.limit) q.set('limit', String(params.limit));
  if (params?.cursor) q.set('cursor', params.cursor);
  const qs = q.toString();
  const url = `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/uploads${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, { method: 'GET', credentials: 'include' });
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to list uploads (${res.status})`);
  }
  return (await res.json()) as { items: WorkspaceUploadAsset[]; nextCursor: string | null };
}

export type ListContentPlansParams = {
  limit?: number;
  cursor?: string;
  status?: 'draft' | 'in_progress' | 'completed' | 'archived';
};

/**
 * GET /workspaces/:workspaceId/content-plans
 */
export async function listContentPlans(
  workspaceId: string,
  params?: ListContentPlansParams
): Promise<{ items: ApiContentPlanRow[]; nextCursor: string | null }> {
  const q = new URLSearchParams();
  if (params?.limit) q.set('limit', String(params.limit));
  if (params?.cursor) q.set('cursor', params.cursor);
  if (params?.status) q.set('status', params.status);

  const qs = q.toString();
  const url = `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans${qs ? `?${qs}` : ''}`;

  const res = await fetch(url, { method: 'GET', credentials: 'include' });
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to list plans (${res.status})`);
  }
  return (await res.json()) as { items: ApiContentPlanRow[]; nextCursor: string | null };
}

/**
 * GET /workspaces/:workspaceId/content-plans/:planId
 */
export async function getContentPlan(
  workspaceId: string,
  planId: string
): Promise<{ plan: ApiContentPlanRow }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}`,
    { method: 'GET', credentials: 'include' }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to load plan (${res.status})`);
  }
  return (await res.json()) as { plan: ApiContentPlanRow };
}

/**
 * DELETE /workspaces/:workspaceId/content-plans/:planId
 */
export async function deleteContentPlan(workspaceId: string, planId: string): Promise<void> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}`,
    { method: 'DELETE', credentials: 'include' }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to delete plan (${res.status})`);
  }
}

/**
 * PATCH /workspaces/:workspaceId/content-plans/:planId/status
 */
export async function updateContentPlanStatus(
  workspaceId: string,
  planId: string,
  status: ContentPlanStatusUpdateValue
): Promise<{ plan: ApiContentPlanRow }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/status`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to update plan status (${res.status})`);
  }
  return (await res.json()) as { plan: ApiContentPlanRow };
}

/**
 * PATCH /workspaces/:workspaceId/content-plans/:planId/manual
 */
export async function updateContentPlanManual(
  workspaceId: string,
  planId: string,
  body: {
    topic: string;
    goal: string;
    strategy?: Record<string, unknown> | null;
    knowledgeBase?: {
      notes?: string[];
      links?: string[];
      assetIds?: string[];
    };
    posts: ManualContentPlanPostInput[];
  }
): Promise<{ plan: ApiContentPlanRow }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/manual`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to save manual edits (${res.status})`);
  }
  return (await res.json()) as { plan: ApiContentPlanRow };
}

export type PlanEditChatSessionSummary = {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * POST /workspaces/:workspaceId/content-plans/:planId/chat/sessions
 */
export async function createPlanEditChatSession(
  workspaceId: string,
  planId: string,
  body?: { title?: string }
): Promise<{ session: PlanEditChatSessionSummary }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/chat/sessions`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to create chat session (${res.status})`);
  }
  return (await res.json()) as { session: PlanEditChatSessionSummary };
}

/**
 * GET /workspaces/:workspaceId/content-plans/:planId/chat/sessions
 */
export async function listPlanEditChatSessions(
  workspaceId: string,
  planId: string
): Promise<{ sessions: PlanEditChatSessionSummary[] }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/chat/sessions`,
    { method: 'GET', credentials: 'include' }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to list chat sessions (${res.status})`);
  }
  return (await res.json()) as { sessions: PlanEditChatSessionSummary[] };
}

/**
 * GET /workspaces/:workspaceId/content-plans/:planId/chat/sessions/:sessionId
 */
export async function getPlanEditChatSession(
  workspaceId: string,
  planId: string,
  sessionId: string
): Promise<{ session: Record<string, unknown> }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/chat/sessions/${encodeURIComponent(sessionId)}`,
    { method: 'GET', credentials: 'include' }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to load chat session (${res.status})`);
  }
  return (await res.json()) as { session: Record<string, unknown> };
}

/**
 * POST /workspaces/:workspaceId/content-plans/:planId/chat/runs/:runId/confirm
 */
export async function confirmPlanEditChatRun(
  workspaceId: string,
  planId: string,
  runId: string
): Promise<Record<string, unknown>> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/chat/runs/${encodeURIComponent(runId)}/confirm`,
    { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to apply edits (${res.status})`);
  }
  return (await res.json()) as Record<string, unknown>;
}

/**
 * POST /workspaces/:workspaceId/content-plans/:planId/chat/runs/:runId/decline
 */
export async function declinePlanEditChatRun(
  workspaceId: string,
  planId: string,
  runId: string
): Promise<{ ok: boolean }> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(planId)}/chat/runs/${encodeURIComponent(runId)}/decline`,
    { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' }
  );
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* keep */
    }
    throw new Error(message || `Failed to decline (${res.status})`);
  }
  return (await res.json()) as { ok: boolean };
}
