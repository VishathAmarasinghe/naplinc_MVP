import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type {
  GhostwriterAnswer,
  GhostwriterPostTypeId,
  GhostwriterQuestion,
  GhostwriterUnderstandingSummary,
} from '@/components/contentCreation/ghostwriter/types';

export type GhostwriterSessionApiDto = {
  sessionId: string;
  phase:
    | 'post_type'
    | 'core_idea'
    | 'questions'
    | 'summary'
    | 'generating'
    | 'complete';
  postType: GhostwriterPostTypeId | null;
  coreIdea: string;
  answers: GhostwriterAnswer[];
  currentQuestion: GhostwriterQuestion | null;
  questionIndex: number;
  totalQuestionsAsked: number;
  summary: GhostwriterUnderstandingSummary | null;
  generatedDraft: string | null;
  postGenerationRunId: string | null;
};

export type GhostwriterGenerateResponse = {
  session: GhostwriterSessionApiDto;
  runId: string;
  validation: { ok: boolean; issues: string[] };
};

const client = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  withCredentials: true,
  timeout: 120000,
  headers: { 'Content-Type': 'application/json' },
});

export const ghostwriterService = {
  async createSession(
    workspaceId: string,
    postType: GhostwriterPostTypeId
  ): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.post<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions`,
      { postType }
    );
    return data.session;
  },

  async getSession(workspaceId: string, sessionId: string): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.get<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}`
    );
    return data.session;
  },

  async submitCoreIdea(
    workspaceId: string,
    sessionId: string,
    coreIdea: string
  ): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.post<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}/core-idea`,
      { coreIdea }
    );
    return data.session;
  },

  async submitAnswer(
    workspaceId: string,
    sessionId: string,
    answer: GhostwriterAnswer
  ): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.post<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}/answers`,
      answer
    );
    return data.session;
  },

  async updateSummary(
    workspaceId: string,
    sessionId: string,
    summary: GhostwriterUnderstandingSummary
  ): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.patch<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}/summary`,
      summary
    );
    return data.session;
  },

  async regenerateSummary(
    workspaceId: string,
    sessionId: string
  ): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.post<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}/summary/regenerate`
    );
    return data.session;
  },

  async generateDraft(
    workspaceId: string,
    sessionId: string
  ): Promise<GhostwriterGenerateResponse> {
    const { data } = await client.post<GhostwriterGenerateResponse>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}/generate`
    );
    return data;
  },

  async backToQuestions(
    workspaceId: string,
    sessionId: string
  ): Promise<GhostwriterSessionApiDto> {
    const { data } = await client.post<{ session: GhostwriterSessionApiDto }>(
      `/workspaces/${workspaceId}/ghostwriter/sessions/${sessionId}/back-to-questions`
    );
    return data.session;
  },
};
