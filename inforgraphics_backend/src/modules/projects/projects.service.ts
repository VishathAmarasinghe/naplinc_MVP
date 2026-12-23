import { prisma } from "../../lib/prisma";
import { streamPostDesignPipeline } from "../agentsV2/bodyComposer/streamPostDesignPipeline";
import type { CanvasPreset } from "../../types/canvas";
import type { ContentPlan } from "../../types/contentPlan";
import type { CompiledLayout } from "../../types/layoutTree";

export type ComposedDocumentDto = {
  html: string;
  css: string;
};

export type ProjectDto = {
  id: string;
  title: string;
  canvasPreset: CanvasPreset;
  brief: string | null;
  contentPlan: ContentPlan | null;
  postDesign: Record<string, unknown> | null;
  composedDocument: ComposedDocumentDto | null;
  sectionOrder: string[];
  compiledLayout: CompiledLayout | null;
  createdAt: string;
  updatedAt: string;
};

function toDto(row: {
  id: string;
  title: string;
  canvasPreset: string;
  brief: string | null;
  contentPlan: unknown;
  postDesign: unknown;
  composedDocument: unknown;
  sectionOrder: unknown;
  compiledLayout: unknown;
  createdAt: Date;
  updatedAt: Date;
}): ProjectDto {
  return {
    id: row.id,
    title: row.title,
    canvasPreset: row.canvasPreset as CanvasPreset,
    brief: row.brief,
    contentPlan: (row.contentPlan as ContentPlan | null) ?? null,
    postDesign: (row.postDesign as Record<string, unknown> | null) ?? null,
    composedDocument:
      (row.composedDocument as ComposedDocumentDto | null) ?? null,
    sectionOrder: (row.sectionOrder as string[] | null) ?? [],
    compiledLayout: (row.compiledLayout as CompiledLayout | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listProjects(): Promise<ProjectDto[]> {
  const rows = await prisma.infographicProject.findMany({
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toDto);
}

export async function getProject(id: string): Promise<ProjectDto | null> {
  const row = await prisma.infographicProject.findUnique({ where: { id } });
  return row ? toDto(row) : null;
}

export async function createProject(input: {
  title: string;
  canvasPreset: CanvasPreset;
  brief?: string;
}): Promise<ProjectDto> {
  const row = await prisma.infographicProject.create({
    data: {
      title: input.title,
      canvasPreset: input.canvasPreset,
      brief: input.brief ?? null,
      sectionOrder: [],
    },
  });
  return toDto(row);
}

export async function updateProject(
  id: string,
  input: Partial<{
    title: string;
    canvasPreset: CanvasPreset;
    brief: string;
    contentPlan: ContentPlan;
    postDesign: Record<string, unknown>;
    composedDocument: ComposedDocumentDto;
    sectionOrder: string[];
    compiledLayout: CompiledLayout;
  }>
): Promise<ProjectDto | null> {
  const existing = await prisma.infographicProject.findUnique({ where: { id } });
  if (!existing) return null;

  const row = await prisma.infographicProject.update({
    where: { id },
    data: {
      title: input.title,
      canvasPreset: input.canvasPreset,
      brief: input.brief,
      contentPlan: input.contentPlan as object | undefined,
      postDesign: input.postDesign as object | undefined,
      composedDocument: input.composedDocument as object | undefined,
      sectionOrder: input.sectionOrder as object | undefined,
      compiledLayout: input.compiledLayout as object | undefined,
    },
  });
  return toDto(row);
}

/** Re-run post-design pipeline from saved plan/brief (replaces legacy grid recompile). */
export async function recomposeProject(id: string): Promise<ProjectDto | null> {
  const project = await getProject(id);
  if (!project?.contentPlan) return project;

  const result = await streamPostDesignPipeline({
    brief: {
      topic: project.brief ?? project.title,
      canvasPreset: project.canvasPreset,
    },
    send: () => {
      /* non-streaming */
    },
  });

  const sectionOrder = result.contentPlan.sections.map((s) => s.id);

  return updateProject(id, {
    title: result.contentPlan.title,
    contentPlan: result.contentPlan,
    postDesign: result.postDesign as Record<string, unknown>,
    composedDocument: result.document,
    sectionOrder,
  });
}

/** @deprecated Use recomposeProject — kept as alias for API compatibility. */
export async function recompileProject(id: string): Promise<ProjectDto | null> {
  return recomposeProject(id);
}
