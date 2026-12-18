import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type {
  ContentRepurposeGenerateBody,
  ContentRepurposeSessionDTO,
} from './contentRepurposeTypes';
import type { PostBrief } from '@/components/contentCreation/contentRepurpose/documents/documentsTypes';

const client = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  withCredentials: true,
  timeout: 300000,
});

export type CreateContentRepurposeSessionOptions = {
  saveToWorkspace?: boolean;
  sourceType?: 'documents' | 'web' | 'notes';
};

export async function createContentRepurposeSession(
  workspaceId: string,
  saveToWorkspaceOrOptions: boolean | CreateContentRepurposeSessionOptions = {}
): Promise<{ session: { id: string } }> {
  const options: CreateContentRepurposeSessionOptions =
    typeof saveToWorkspaceOrOptions === 'boolean'
      ? { saveToWorkspace: saveToWorkspaceOrOptions }
      : saveToWorkspaceOrOptions;
  const { data } = await client.post<{ session: { id: string } }>(
    `/workspaces/${workspaceId}/content-repurpose/sessions`,
    {
      saveToWorkspace: options.saveToWorkspace !== false,
      sourceType: options.sourceType ?? 'documents',
    }
  );
  return data;
}

export async function addContentRepurposeUrls(
  workspaceId: string,
  sessionId: string,
  urls: string[]
): Promise<void> {
  await client.post(`/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/urls`, {
    urls,
  });
}

export async function addContentRepurposeNotes(
  workspaceId: string,
  sessionId: string,
  notes: { title?: string; text: string }[]
): Promise<void> {
  await client.post(`/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/notes`, {
    notes,
  });
}

export async function uploadContentRepurposeFile(
  workspaceId: string,
  sessionId: string,
  file: File
): Promise<void> {
  const form = new FormData();
  form.append('file', file);
  await client.post(
    `/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/files`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
}

export async function startContentRepurposeAnalysis(
  workspaceId: string,
  sessionId: string
): Promise<{ accepted: boolean; alreadyRunning?: boolean }> {
  const { data } = await client.post<{ accepted: boolean; alreadyRunning?: boolean }>(
    `/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/analyze`
  );
  return data;
}

export type ContentRepurposeSessionOverviewItem = {
  id: string;
  sourceType: 'documents' | 'web' | 'notes';
  status: string;
  analysisStep: string | null;
  fileCount: number;
  label: string;
  previewUrl: string | null;
  previewLabel: string | null;
  updatedAt: string;
  queueActive: boolean;
};

export type ContentRepurposeSessionOverview = {
  latest: ContentRepurposeSessionOverviewItem | null;
  history: ContentRepurposeSessionOverviewItem[];
  analyzing: ContentRepurposeSessionOverviewItem[];
  recentlyCompleted: ContentRepurposeSessionOverviewItem[];
};

/** @deprecated */
export type ContentRepurposeActiveSession = ContentRepurposeSessionOverviewItem;

export async function getContentRepurposeSessionOverview(
  workspaceId: string,
  sourceType?: 'documents' | 'web' | 'notes'
): Promise<ContentRepurposeSessionOverview> {
  const { data } = await client.get<ContentRepurposeSessionOverview>(
    `/workspaces/${workspaceId}/content-repurpose/sessions/overview`,
    { params: sourceType ? { sourceType } : undefined }
  );
  return data;
}

export async function getContentRepurposeSession(
  workspaceId: string,
  sessionId: string
): Promise<ContentRepurposeSessionDTO> {
  const { data } = await client.get<ContentRepurposeSessionDTO>(
    `/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}`
  );
  return data;
}

export async function updateContentRepurposeBrief(
  workspaceId: string,
  sessionId: string,
  brief: PostBrief
): Promise<void> {
  await client.patch(`/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/brief`, {
    brief,
  });
}

export async function sendContentRepurposeChat(
  workspaceId: string,
  sessionId: string,
  message: string
): Promise<{ message: { id: string; role: string; content: string; createdAt: string } }> {
  const { data } = await client.post<{
    message: { id: string; role: string; content: string; createdAt: string };
  }>(`/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/chat`, { message });
  return data;
}

export async function deleteContentRepurposeSession(
  workspaceId: string,
  sessionId: string
): Promise<void> {
  await client.delete(`/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}`);
}

export type { ContentRepurposeGenerateBody };
