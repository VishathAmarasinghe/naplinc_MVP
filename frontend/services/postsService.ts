import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type { PostQualityReviewDTO } from './postGenerationTypes';

export type PostStatusGroup = 'PREPARING' | 'REVIEW' | 'READY' | 'PUBLISHED';
export type PostOrigin = 'MANUAL' | 'GENERATION' | 'PLAN_ITEM' | 'REPURPOSE' | 'IMPORT';

export type PostStatus = { id: string; group: PostStatusGroup; name: string; color: string };
export type PostPerson = { id: string; name: string; imageUrl: string | null };
export type PostProfile = { id: string; name: string; headline: string | null; avatarUrl: string | null };
export type PostMediaItem = { assetId: string; altText: string; url: string; mimeType: string };

export type PostContent = {
  text: string;
  media: PostMediaItem[];
  mediaTitle: string | null;
  profileId: string | null;
};

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'CONTENT_MANAGER' | 'TEAM_MEMBER' | 'CLIENT';
export type ApproverInput =
  | { kind: 'MEMBER'; userId: string }
  | { kind: 'ROLE'; role: WorkspaceRole }
  | { kind: 'EMAIL'; email: string };
export type ApprovalMember = { userId: string; name: string; email: string; role: WorkspaceRole };
export type ReviewDecision = 'APPROVED' | 'CHANGES_REQUESTED';

export type ApprovalReviewer = {
  id: string;
  name: string;
  email: string;
  /** Asked by email only, without an account. */
  outside: boolean;
  client: boolean;
  decision: ReviewDecision | null;
  decidedAt: string | null;
  mail: 'PENDING' | 'SENT' | 'FAILED';
  needed: boolean;
  /** No longer in the workspace, or without the role they were asked for. */
  gone: boolean;
};

export type ApprovalStep = {
  name: string;
  /** An owner or admin went on without the answers of this step. */
  skipped: boolean;
  approved: number;
  total: number;
  approvers: string[];
  reviewers: ApprovalReviewer[];
};

export type PostApproval = {
  required: boolean;
  state: 'NONE' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'APPROVED_WITHOUT_REVIEW';
  round: {
    id: string;
    currentStep: number;
    note: string | null;
    dueAt: string | null;
    overdue: boolean;
    requestedBy: PostPerson | null;
    createdAt: string;
    steps: ApprovalStep[];
    changes: { by: string; comment: string; at: string } | null;
  } | null;
  /** Set while this person is asked. */
  mine: { roundId: string; step: number; decision: ReviewDecision | null; needed: boolean } | null;
  actions: { request: boolean; edit: boolean; override: boolean; remind: boolean };
};

export type ApprovalProposal = {
  steps: {
    statusId: string;
    name: string;
    color: string;
    approvers: ApproverInput[];
    /** Default approvers that could not be used, in words. */
    missing: string[];
    mayChange: boolean;
  }[];
  members: ApprovalMember[];
  roles: { role: WorkspaceRole; people: number }[];
  dueAt: string | null;
};

export type ApprovalRequest = {
  revision: number;
  steps: { statusId: string; approvers: ApproverInput[] }[];
  note: string | null;
  dueAt: string | null;
};

export type PostDetail = PostContent & {
  id: string;
  revision: number;
  status: PostStatus;
  author: PostPerson | null;
  profile: PostProfile | null;
  publishState: 'NONE' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'NEEDS_CHECK';
  origin: PostOrigin;
  generationRunId: string | null;
  ideationSessionId: string | null;
  generationIssues: string[];
  qualityReview: PostQualityReviewDTO | null;
  planItem: { id: string; title: string; description: string } | null;
  canEdit: boolean;
  /** The statuses that a save accepts now. */
  moves: string[];
  /** Why the content cannot be changed, whoever asks. */
  locked: 'REVIEW' | 'APPROVED' | null;
  approval: PostApproval;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** The post in the answer to a save on an old revision. */
export type ServerPost = PostDetail;

/** What one save sends. Fields that are left out stay as they are. */
export type PostChange = {
  text?: string;
  media?: { assetId: string; altText: string }[];
  mediaTitle?: string | null;
  profileId?: string | null;
  statusId?: string;
};

export type PostListItem = {
  id: string;
  /** The first 280 characters. */
  text: string;
  status: PostStatus;
  author: PostPerson | null;
  profile: PostProfile | null;
  origin: PostOrigin;
  mediaCount: number;
  thumbnailUrl: string | null;
  commentCount: number;
  approval: {
    state: PostApproval['state'];
    needsApproval: boolean;
    approved: number;
    total: number;
    stepName: string | null;
    dueAt: string | null;
    overdue: boolean;
  } | null;
  canEdit: boolean;
  updatedAt: string;
  archivedAt: string | null;
};

/** What dropping a card on a status does, or why it is refused. */
export type DropCode =
  | 'MOVE'
  | 'REQUEST'
  | 'EDIT'
  | 'SKIP'
  | 'OVERRIDE'
  | 'NOT_YOURS'
  | 'NEEDS_APPROVAL'
  | 'IS_APPROVED'
  | 'STEP_BACK'
  | 'NO_SKIP'
  | 'NOT_A_STEP'
  | 'ONLY_BY_POSTING'
  | 'PUBLISHED';

export type BoardCard = PostListItem & {
  revision: number;
  /** By status id, for every status but its own. Inside its own column every card can be sorted. */
  drops: Record<string, DropCode>;
  /** This person is asked and has not answered. */
  waitsForMe: boolean;
};
export type BoardColumn = PostStatus & { total: number; cards: BoardCard[] };
export type Board = { columns: BoardColumn[] };
export type BoardQuery = { authorId?: string; profileId?: string; waiting?: boolean; perColumn?: number };

export type PostListQuery = {
  search?: string;
  statusId?: string;
  authorId?: string;
  profileId?: string;
  from?: string;
  to?: string;
  archived?: boolean;
  cursor?: string;
  limit?: number;
};

export type PostOptions = { statuses: PostStatus[]; authors: PostPerson[]; profiles: PostProfile[] };

export type PostVersion = {
  id: string;
  reason: 'CREATED' | 'EDIT' | 'RESTORE' | 'APPROVAL' | 'PUBLISH';
  author: PostPerson | null;
  content: PostContent;
  createdAt: string;
};

export type PostEvent = {
  id: string;
  type:
    | 'CREATED'
    | 'EDITED'
    | 'STATUS_CHANGED'
    | 'RESTORED'
    | 'ARCHIVED'
    | 'UNARCHIVED'
    | 'APPROVAL_REQUESTED'
    | 'STEP_APPROVED'
    | 'CHANGES_REQUESTED'
    | 'APPROVAL_CANCELLED'
    | 'APPROVED_WITHOUT_REVIEW'
    | 'STEP_SKIPPED';
  data: {
    from?: string;
    to?: string;
    origin?: PostOrigin;
    versionCreatedAt?: string;
    stepName?: string;
    /** Done with the review link sent to this address; then there is no actor. */
    linkEmail?: string;
    reason?: string;
  };
  actor: PostPerson | null;
  createdAt: string;
};

export type PostComment = {
  id: string;
  parentId: string | null;
  author: PostPerson | null;
  /** Written with the review link sent to this address. */
  linkEmail: string | null;
  text: string;
  resolvedAt: string | null;
  createdAt: string;
};

export type ImportFile = { name: string; content: string };
export type ImportedDraft = { source: string; text: string };

export type RemediateInput = { postText: string; metricId: string; improvements: string[] };

const client = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  withCredentials: true,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});
/** AI answers and uploads take longer. */
const SLOW = { timeout: 120_000 };

const base = (workspaceId: string) => `/workspaces/${workspaceId}/posts`;

/** The present post when a save was refused because someone else saved first. */
export function conflictPost(error: unknown): ServerPost | null {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return null;
  return (error.response.data as { post?: ServerPost }).post ?? null;
}

export function errorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? (error.response?.status ?? null) : null;
}

async function postApproval(workspaceId: string, postId: string, action: string, body: object): Promise<PostDetail> {
  const { data } = await client.post<{ post: PostDetail }>(`${base(workspaceId)}/${postId}/approval/${action}`, body);
  return data.post;
}

export const postsService = {
  async list(workspaceId: string, query: PostListQuery, signal?: AbortSignal) {
    const { data } = await client.get<{ items: PostListItem[]; nextCursor: string | null }>(base(workspaceId), {
      params: query,
      signal,
    });
    return data;
  },

  async options(workspaceId: string): Promise<PostOptions> {
    const { data } = await client.get<PostOptions>(`${base(workspaceId)}/options`);
    return data;
  },

  async create(workspaceId: string, planItemId?: string): Promise<PostDetail> {
    const { data } = await client.post<{ post: PostDetail }>(base(workspaceId), { planItemId });
    return data.post;
  },

  async fromRun(workspaceId: string, body: { runId: string; text?: string; planItemId?: string }) {
    const { data } = await client.post<{ post: PostDetail; created: boolean }>(`${base(workspaceId)}/from-run`, body);
    return data;
  },

  async import(workspaceId: string, files: ImportFile[], dryRun: boolean) {
    const { data } = await client.post<{ drafts: ImportedDraft[]; created: number }>(
      `${base(workspaceId)}/import`,
      { files, dryRun },
      SLOW
    );
    return data;
  },

  /** The posts that wait for this person's answer, the most urgent first. */
  async waiting(workspaceId: string): Promise<{ items: PostListItem[]; count: number }> {
    const { data } = await client.get<{ items: PostListItem[]; count: number }>(`${base(workspaceId)}/waiting`);
    return data;
  },

  async approvalProposal(workspaceId: string, postId: string): Promise<ApprovalProposal> {
    const { data } = await client.get<{ proposal: ApprovalProposal }>(`${base(workspaceId)}/${postId}/approval/proposal`);
    return data.proposal;
  },

  requestApproval(workspaceId: string, postId: string, body: ApprovalRequest) {
    return postApproval(workspaceId, postId, 'request', body);
  },

  decide(
    workspaceId: string,
    postId: string,
    body: { roundId: string; step: number; decision: ReviewDecision; comment?: string },
  ) {
    return postApproval(workspaceId, postId, 'decision', body);
  },

  /** Opens a locked post for changes; ends its review or its approval. */
  reopen(workspaceId: string, postId: string, revision: number, statusId?: string) {
    return postApproval(workspaceId, postId, 'edit', { revision, statusId });
  },

  approveWithoutReview(workspaceId: string, postId: string, revision: number, reason: string, statusId?: string) {
    return postApproval(workspaceId, postId, 'override', { revision, reason, statusId });
  },

  /** Goes on to a later review step without the answers of the present one. */
  skipStep(workspaceId: string, postId: string, revision: number, reason: string, statusId: string) {
    return postApproval(workspaceId, postId, 'skip', { revision, reason, statusId });
  },

  async board(workspaceId: string, query: BoardQuery): Promise<Board> {
    const { data } = await client.get<{ board: Board }>(`${base(workspaceId)}/board`, { params: query });
    return data.board;
  },

  /** Puts a card directly below another one of its column, or on top. */
  async place(workspaceId: string, postId: string, statusId: string, belowId: string | null): Promise<void> {
    await client.post(`${base(workspaceId)}/${postId}/place`, { statusId, belowId });
  },

  remind(workspaceId: string, postId: string, reviewerId: string) {
    return postApproval(workspaceId, postId, `reviewers/${reviewerId}/remind`, {});
  },

  async get(workspaceId: string, postId: string): Promise<PostDetail> {
    const { data } = await client.get<{ post: PostDetail }>(`${base(workspaceId)}/${postId}`);
    return data.post;
  },

  async save(workspaceId: string, postId: string, revision: number, change: PostChange): Promise<PostDetail> {
    const { data } = await client.patch<{ post: PostDetail }>(`${base(workspaceId)}/${postId}`, {
      revision,
      ...change,
    });
    return data.post;
  },

  async archive(workspaceId: string, postId: string): Promise<PostDetail> {
    const { data } = await client.post<{ post: PostDetail }>(`${base(workspaceId)}/${postId}/archive`);
    return data.post;
  },

  async unarchive(workspaceId: string, postId: string): Promise<PostDetail> {
    const { data } = await client.post<{ post: PostDetail }>(`${base(workspaceId)}/${postId}/unarchive`);
    return data.post;
  },

  async remove(workspaceId: string, postId: string): Promise<void> {
    await client.delete(`${base(workspaceId)}/${postId}`);
  },

  async versions(workspaceId: string, postId: string): Promise<PostVersion[]> {
    const { data } = await client.get<{ versions: PostVersion[] }>(`${base(workspaceId)}/${postId}/versions`);
    return data.versions;
  },

  async restore(workspaceId: string, postId: string, versionId: string, revision: number): Promise<PostDetail> {
    const { data } = await client.post<{ post: PostDetail }>(
      `${base(workspaceId)}/${postId}/versions/${versionId}/restore`,
      { revision }
    );
    return data.post;
  },

  async events(workspaceId: string, postId: string): Promise<PostEvent[]> {
    const { data } = await client.get<{ events: PostEvent[] }>(`${base(workspaceId)}/${postId}/events`);
    return data.events;
  },

  async comments(workspaceId: string, postId: string): Promise<PostComment[]> {
    const { data } = await client.get<{ comments: PostComment[] }>(`${base(workspaceId)}/${postId}/comments`);
    return data.comments;
  },

  async addComment(
    workspaceId: string,
    postId: string,
    body: { text: string; parentId?: string }
  ): Promise<PostComment[]> {
    const { data } = await client.post<{ comments: PostComment[] }>(`${base(workspaceId)}/${postId}/comments`, body);
    return data.comments;
  },

  async resolveComment(
    workspaceId: string,
    postId: string,
    commentId: string,
    resolved: boolean
  ): Promise<PostComment[]> {
    const { data } = await client.patch<{ comments: PostComment[] }>(
      `${base(workspaceId)}/${postId}/comments/${commentId}`,
      { resolved }
    );
    return data.comments;
  },

  async qualityReview(workspaceId: string, postId: string, postText: string, signal?: AbortSignal) {
    const { data } = await client.post<{ review: PostQualityReviewDTO }>(
      `${base(workspaceId)}/${postId}/quality-review`,
      { postText },
      { ...SLOW, signal }
    );
    return data.review;
  },

  async remediate(workspaceId: string, postId: string, body: RemediateInput, signal?: AbortSignal) {
    const { data } = await client.post<{ postText: string; notes: string }>(
      `${base(workspaceId)}/${postId}/quality-review/remediate`,
      body,
      { ...SLOW, signal }
    );
    return data;
  },

  /** Stores a file of the workspace. The post keeps its id. */
  async uploadMedia(workspaceId: string, file: File): Promise<Omit<PostMediaItem, 'altText'>> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await client.post<{ asset: { id: string; url: string; mimeType: string } }>(
      `/workspaces/${workspaceId}/uploads`,
      form,
      { ...SLOW, headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return { assetId: data.asset.id, url: data.asset.url, mimeType: data.asset.mimeType };
  },
};
