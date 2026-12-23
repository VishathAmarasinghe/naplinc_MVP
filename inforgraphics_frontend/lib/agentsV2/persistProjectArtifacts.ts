import { infographicApi } from "@/lib/api/client";
import type { ContentPlan } from "@/types/infographic";
import type { ComposedDocument, PostDesignSpec } from "@/types/postDesign";

export type ProjectArtifacts = {
  contentPlan?: ContentPlan | null;
  postDesign?: PostDesignSpec | null;
  composedDocument?: ComposedDocument | null;
  title?: string;
};

/** Persist Agent 1/2 outputs on an infographic project (best-effort). */
export async function persistProjectArtifacts(
  projectId: string,
  artifacts: ProjectArtifacts
): Promise<void> {
  const body: Parameters<typeof infographicApi.updateProject>[1] = {};

  if (artifacts.contentPlan !== undefined) {
    body.contentPlan = artifacts.contentPlan ?? undefined;
  }
  if (artifacts.postDesign !== undefined) {
    body.postDesign = artifacts.postDesign ?? undefined;
  }
  if (artifacts.composedDocument !== undefined) {
    body.composedDocument = artifacts.composedDocument ?? undefined;
  }
  if (artifacts.title) {
    body.title = artifacts.title;
  }

  if (Object.keys(body).length === 0) return;

  await infographicApi.updateProject(projectId, body);
}
