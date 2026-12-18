import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5500/api';

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

export interface LinkedInConnectionRow {
  id: string;
  name: string;
  headline: string;
  avatarUrl: string;
  type: 'personal' | 'page';
}

export interface LinkedInConnectionsResponse {
  personal: LinkedInConnectionRow[];
  organization: LinkedInConnectionRow[];
}

/** Full-page navigation URL (sets session cookie on API host). */
export function linkedInOAuthStartUrl(
  workspaceId: string,
  kind: 'PERSONAL' | 'ORGANIZATION' = 'PERSONAL'
): string {
  return `${API_URL}/workspaces/${encodeURIComponent(workspaceId)}/linkedin/oauth/start?kind=${kind}`;
}

export const linkedinConnectionsService = {
  async list(workspaceId: string): Promise<LinkedInConnectionsResponse> {
    const { data } = await api.get<LinkedInConnectionsResponse>(
      `/workspaces/${encodeURIComponent(workspaceId)}/linkedin-connections`
    );
    return data;
  },

  async remove(workspaceId: string, connectionId: string): Promise<LinkedInConnectionsResponse> {
    const { data } = await api.delete<LinkedInConnectionsResponse>(
      `/workspaces/${encodeURIComponent(workspaceId)}/linkedin-connections/${encodeURIComponent(connectionId)}`
    );
    return data;
  },
};
