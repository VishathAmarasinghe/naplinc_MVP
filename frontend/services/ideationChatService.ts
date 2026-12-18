import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type { ConversationSessionState } from '@/components/contentCreation/conversation/types';

export type IdeationChatSessionApiDto = {
  sessionId: string;
  phase: ConversationSessionState['phase'];
  messages: ConversationSessionState['messages'];
  extractedContext: ConversationSessionState['extractedContext'];
  generationReady: boolean;
  readinessScore: number;
  developedSummary: ConversationSessionState['developedSummary'];
  generatedDraft: string | null;
  postGenerationRunId: string | null;
};

export type IdeationChatGenerateResponse = {
  session: IdeationChatSessionApiDto;
  runId: string;
  validation: { ok: boolean; issues: string[] };
};

export type IdeationChatRegenerateIntoRunResponse = {
  session: IdeationChatSessionApiDto;
  runId: string;
  postText: string;
  validation: { ok: boolean; issues: string[] };
};

const client = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  withCredentials: true,
  timeout: 180000,
  headers: { 'Content-Type': 'application/json' },
});

export const ideationChatService = {
  async createSession(workspaceId: string): Promise<IdeationChatSessionApiDto> {
    const { data } = await client.post<{ session: IdeationChatSessionApiDto }>(
      `/workspaces/${workspaceId}/ideation-chat/sessions`
    );
    return data.session;
  },

  async getSession(workspaceId: string, sessionId: string): Promise<IdeationChatSessionApiDto> {
    const { data } = await client.get<{ session: IdeationChatSessionApiDto }>(
      `/workspaces/${workspaceId}/ideation-chat/sessions/${sessionId}`
    );
    return data.session;
  },

  async sendMessage(
    workspaceId: string,
    sessionId: string,
    content: string
  ): Promise<IdeationChatSessionApiDto> {
    const { data } = await client.post<{ session: IdeationChatSessionApiDto }>(
      `/workspaces/${workspaceId}/ideation-chat/sessions/${sessionId}/messages`,
      { content }
    );
    return data.session;
  },

  async prepareSummary(
    workspaceId: string,
    sessionId: string
  ): Promise<IdeationChatSessionApiDto> {
    const { data } = await client.post<{ session: IdeationChatSessionApiDto }>(
      `/workspaces/${workspaceId}/ideation-chat/sessions/${sessionId}/prepare-summary`
    );
    return data.session;
  },

  async generateDraft(
    workspaceId: string,
    sessionId: string
  ): Promise<IdeationChatGenerateResponse> {
    const { data } = await client.post<IdeationChatGenerateResponse>(
      `/workspaces/${workspaceId}/ideation-chat/sessions/${sessionId}/generate`
    );
    return data;
  },

  async regenerateIntoRun(
    workspaceId: string,
    sessionId: string,
    runId: string
  ): Promise<IdeationChatRegenerateIntoRunResponse> {
    const { data } = await client.post<IdeationChatRegenerateIntoRunResponse>(
      `/workspaces/${workspaceId}/ideation-chat/sessions/${sessionId}/regenerate-into-run`,
      { runId }
    );
    return data;
  },
};
