import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type { PostStatus, PostStatusGroup } from './postsService';

export const STATUSES_MAX = 12;
export const STATUS_NAME_MAX = 40;

export type WorkspaceStatus = PostStatus & {
  /** Archived ones too. */
  posts: number;
  /** A step of an open review. */
  inOpenReview: boolean;
};

const client = axios.create({ baseURL: API_CONFIG.BASE_URL, withCredentials: true, timeout: 30_000 });
const base = (workspaceId: string) => `/workspaces/${workspaceId}/statuses`;
type Answer = { statuses: WorkspaceStatus[] };

/** Every change answers the whole list. */
export const statusesService = {
  async list(workspaceId: string) {
    return (await client.get<Answer>(base(workspaceId))).data.statuses;
  },

  async add(workspaceId: string, input: { group: PostStatusGroup; name: string; color: string }) {
    return (await client.post<Answer>(base(workspaceId), input)).data.statuses;
  },

  async update(workspaceId: string, statusId: string, input: { name: string; color: string }) {
    return (await client.patch<Answer>(`${base(workspaceId)}/${statusId}`, input)).data.statuses;
  },

  async order(workspaceId: string, group: PostStatusGroup, statusIds: string[]) {
    return (await client.put<Answer>(`${base(workspaceId)}/order`, { group, statusIds })).data.statuses;
  },

  /** Its posts go to `moveTo`, which is needed when there are any. */
  async remove(workspaceId: string, statusId: string, moveTo?: string) {
    return (await client.delete<Answer>(`${base(workspaceId)}/${statusId}`, { params: { moveTo } })).data.statuses;
  },
};
