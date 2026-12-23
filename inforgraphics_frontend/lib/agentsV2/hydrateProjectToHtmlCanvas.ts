import { applyPostDesign } from "@/lib/agentsV2/applyPostDesign";
import { applyContentPlanDesign } from "@/lib/agentsV2/applyContentPlanDesign";
import type { InfographicProject } from "@/types/infographic";

/** Load saved project artifacts into the `/` HTML canvas editor. */
export async function hydrateProjectToHtmlCanvas(
  project: InfographicProject
): Promise<void> {
  if (project.composedDocument && project.postDesign) {
    await applyPostDesign({
      document: project.composedDocument,
      postDesign: project.postDesign,
      contentPlan: project.contentPlan ?? undefined,
    });
    return;
  }

  if (project.contentPlan) {
    await applyContentPlanDesign(project.contentPlan);
  }
}
