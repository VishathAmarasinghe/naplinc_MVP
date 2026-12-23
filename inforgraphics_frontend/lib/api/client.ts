import type {
  ContentPlan,
  CanvasPreset,
  InfographicProject,
} from "@/types/infographic";
import type { ComposedDocument, PostDesignSpec } from "@/types/postDesign";

const API_BASE =
  process.env.NEXT_PUBLIC_INFOGRAPHICS_API_URL ?? "http://localhost:4100";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export const infographicApi = {
  listProjects: () =>
    request<{ projects: InfographicProject[] }>("/api/projects"),

  createProject: (body: { title: string; canvasPreset: CanvasPreset; brief?: string }) =>
    request<{ project: InfographicProject }>("/api/projects", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getProject: (id: string) =>
    request<{ project: InfographicProject }>(`/api/projects/${id}`),

  updateProject: (
    id: string,
    body: Partial<{
      title: string;
      canvasPreset: CanvasPreset;
      contentPlan: ContentPlan;
      postDesign: PostDesignSpec;
      composedDocument: ComposedDocument;
      sectionOrder: string[];
    }>
  ) =>
    request<{ project: InfographicProject }>(`/api/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  generatePlan: (
    id: string,
    body: { topic: string; audience?: string; tone?: string; bullets?: string[] }
  ) =>
    request<{ project: InfographicProject; warning?: string }>(
      `/api/projects/${id}/generate/plan`,
      { method: "POST", body: JSON.stringify(body) }
    ),

  generateDesign: (
    id: string,
    body: { topic: string; audience?: string; tone?: string; bullets?: string[] }
  ) =>
    request<{
      project: InfographicProject;
      contentPlan: ContentPlan;
      postDesign: PostDesignSpec;
      composedDocument: ComposedDocument;
      usedFallback?: boolean;
      warning?: string;
    }>(`/api/projects/${id}/generate/design`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  recompose: (id: string) =>
    request<{ project: InfographicProject }>(`/api/projects/${id}/recompose`, {
      method: "POST",
    }),

  recompile: (id: string) =>
    request<{ project: InfographicProject }>(`/api/projects/${id}/recompile`, {
      method: "POST",
    }),
};
