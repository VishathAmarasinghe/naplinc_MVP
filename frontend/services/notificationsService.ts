import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';

export type AppNotification = {
  id: string;
  type:
    | 'POST_COMMENT'
    | 'APPROVAL_REQUESTED'
    | 'APPROVAL_REMINDER'
    | 'APPROVAL_CANCELLED'
    | 'POST_APPROVED'
    | 'CHANGES_REQUESTED';
  postId: string | null;
  workspaceId: string;
  workspaceName: string;
  data: { actorName: string; excerpt: string; stepName?: string };
  readAt: string | null;
  createdAt: string;
};

const client = axios.create({
  baseURL: `${API_CONFIG.BASE_URL}/notifications`,
  withCredentials: true,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

export const notificationsService = {
  /** The newest 20, of all workspaces. */
  async list(): Promise<AppNotification[]> {
    const { data } = await client.get<{ notifications: AppNotification[] }>('/');
    return data.notifications;
  },

  async unreadCount(): Promise<number> {
    const { data } = await client.get<{ count: number }>('/unread-count');
    return data.count;
  },

  /** Answers how many are still unread. */
  async markRead(which: { ids: string[] } | { all: true } | { postId: string }): Promise<number> {
    const { data } = await client.post<{ count: number }>('/read', which);
    return data.count;
  },
};
