import type {
  CompiledLayout,
  ContentPlan,
  CanvasPreset,
  InfographicProject,
} from "@/types/infographic";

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

  recompile: (id: string) =>
    request<{ project: InfographicProject }>(`/api/projects/${id}/recompile`, {
      method: "POST",
    }),

  compile: (body: {
    contentPlan: ContentPlan;
    sectionOrder: string[];
    canvasPreset: CanvasPreset;
  }) =>
    request<{ compiledLayout: CompiledLayout }>("/api/projects/compile", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
