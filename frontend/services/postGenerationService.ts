import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type {
  PostGenerationCreateResponse,
  PostGenerationRunListResponseDTO,
  PostGenerationSavedRunDTO,
  TextPostGenerationPayload,
} from './postGenerationTypes';

export type {
  PostGenerationCreateResponse,
  PostGenerationSavedRunDTO,
  PostGenerationRunListResponseDTO,
  TextPostGenerationPayload,
  PostQualityMetricDTO,
  PostQualityConfidence,
} from './postGenerationTypes';
export { consumePostGenerationStream } from './postGenerationStream';
export type { PostGenerationStreamEvent, StreamStepId } from './postGenerationStream';

const client = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  withCredentials: true,
  timeout: 120000,
  headers: { 'Content-Type': 'application/json' },
});

export const postGenerationService = {
  async createRun(workspaceId: string, payload: TextPostGenerationPayload): Promise<PostGenerationCreateResponse> {
    const { data } = await client.post<PostGenerationCreateResponse>(
      `/workspaces/${workspaceId}/post-generation-runs`,
      payload
    );
    return data;
  },

  async listRuns(workspaceId: string, options?: { limit?: number }): Promise<PostGenerationRunListResponseDTO> {
    const { data } = await client.get<PostGenerationRunListResponseDTO>(
      `/workspaces/${workspaceId}/post-generation-runs`,
      { params: options?.limit != null ? { limit: options.limit } : undefined }
    );
    return data;
  },

  async getRun(workspaceId: string, runId: string): Promise<PostGenerationSavedRunDTO> {
    const { data } = await client.get<PostGenerationSavedRunDTO>(
      `/workspaces/${workspaceId}/post-generation-runs/${runId}`
    );
    return data;
  },
};
