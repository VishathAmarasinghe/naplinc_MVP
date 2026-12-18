import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5500/api';

export const WORKSPACE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

export interface WorkspaceSummaryDto {
  id: string;
  name: string;
  plan: string;
  role: string;
  roleKey: string;
  imageUrl: string | null;
  memberCount?: number;
  createdAtLabel?: string;
}

export interface SessionUserDto {
  id: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
  activeWorkspaceId: string | null;
  workspaces: WorkspaceSummaryDto[];
}

export interface MemberRowDto {
  id: string;
  kind: 'member' | 'invite';
  name: string;
  email: string;
  joinedAtLabel: string;
  role: string;
  roleKey: string;
  state: 'active' | 'invited' | 'declined' | 'inactive';
}

export const workspaceService = {
  /**
   * Uploads a workspace image to the API (multipart). The server stores the file under
   * `uploads/workspaces/` and returns an absolute URL to persist on the workspace.
   */
  async uploadWorkspaceImage(file: File): Promise<{ imageUrl: string }> {
    if (file.size > WORKSPACE_IMAGE_MAX_BYTES) {
      throw new Error(`Image must be ${WORKSPACE_IMAGE_MAX_BYTES / (1024 * 1024)} MB or smaller.`);
    }
    const form = new FormData();
    form.append('image', file);
    const { data } = await api.post('/workspaces/upload-image', form, {
      maxBodyLength: WORKSPACE_IMAGE_MAX_BYTES + 512 * 1024,
      maxContentLength: WORKSPACE_IMAGE_MAX_BYTES + 512 * 1024,
    });
    return data;
  },

  async listWorkspaces(): Promise<{ workspaces: WorkspaceSummaryDto[] }> {
    const { data } = await api.get('/workspaces');
    return data;
  },

  async setActiveWorkspace(workspaceId: string): Promise<{ user: SessionUserDto }> {
    const { data } = await api.patch('/workspaces/me/active', { workspaceId });
    return data;
  },

  async acceptInvite(token: string): Promise<{ user: SessionUserDto }> {
    const { data } = await api.post('/workspaces/invites/accept', { token });
    return data;
  },

  async createWorkspace(body: { name: string; imageUrl?: string | null }): Promise<{ user: SessionUserDto }> {
    const { data } = await api.post('/workspaces', body);
    return data;
  },

  async updateWorkspace(
    workspaceId: string,
    body: { name?: string; imageUrl?: string | null }
  ): Promise<{ user: SessionUserDto }> {
    const { data } = await api.patch(`/workspaces/${workspaceId}`, body);
    return data;
  },

  async deleteWorkspace(workspaceId: string): Promise<{ user: SessionUserDto }> {
    const { data } = await api.delete(`/workspaces/${workspaceId}`);
    return data;
  },

  async getMembers(workspaceId: string): Promise<{ members: MemberRowDto[] }> {
    const { data } = await api.get(`/workspaces/${workspaceId}/members`);
    return data;
  },

  async sendInvite(
    workspaceId: string,
    body: { email: string; role: string }
  ): Promise<{ members: MemberRowDto[] }> {
    const { data } = await api.post(`/workspaces/${workspaceId}/invites`, body);
    return data;
  },

  async updateMemberRole(
    workspaceId: string,
    memberId: string,
    role: string
  ): Promise<{ members: MemberRowDto[] }> {
    const { data } = await api.patch(`/workspaces/${workspaceId}/members/${memberId}`, { role });
    return data;
  },

  async deactivateMember(workspaceId: string, memberId: string): Promise<{ members: MemberRowDto[] }> {
    const { data } = await api.post(`/workspaces/${workspaceId}/members/${memberId}/deactivate`);
    return data;
  },
};
