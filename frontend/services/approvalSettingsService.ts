import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type { ApprovalMember, ApproverInput } from './postsService';

export type ApprovalSettings = {
  required: boolean;
  writerMayChange: boolean;
  defaultDeadlineDays: number | null;
  steps: {
    statusId: string;
    name: string;
    color: string;
    approvers: (ApproverInput & { label: string; gone: boolean })[];
  }[];
  members: ApprovalMember[];
};

export type ApprovalSettingsInput = Omit<ApprovalSettings, 'steps' | 'members'> & {
  steps: { statusId: string; approvers: ApproverInput[] }[];
};

const client = axios.create({ baseURL: API_CONFIG.BASE_URL, withCredentials: true, timeout: 30_000 });
const path = (workspaceId: string) => `/workspaces/${workspaceId}/approval-settings`;

export const approvalSettingsService = {
  async get(workspaceId: string): Promise<ApprovalSettings> {
    const { data } = await client.get<{ settings: ApprovalSettings }>(path(workspaceId));
    return data.settings;
  },

  async save(workspaceId: string, input: ApprovalSettingsInput): Promise<ApprovalSettings> {
    const { data } = await client.put<{ settings: ApprovalSettings }>(path(workspaceId), input);
    return data.settings;
  },
};
