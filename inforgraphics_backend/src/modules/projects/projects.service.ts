import { prisma } from "../../lib/prisma";
import { compileLayout } from "../layoutEngine/compile";
import type { CanvasPreset } from "../../types/canvas";
import type { ContentPlan } from "../../types/contentPlan";
import type { CompiledLayout } from "../../types/layoutTree";

export type ProjectDto = {
  id: string;
  title: string;
  canvasPreset: CanvasPreset;
  brief: string | null;
  contentPlan: ContentPlan | null;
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
      sectionOrder: input.sectionOrder as object | undefined,
      compiledLayout: input.compiledLayout as object | undefined,
    },
  });
  return toDto(row);
}

export async function recompileProject(id: string): Promise<ProjectDto | null> {
  const project = await getProject(id);
  if (!project?.contentPlan) return project;

  const sectionOrder =
    project.sectionOrder.length > 0
      ? project.sectionOrder
      : project.contentPlan.sections.map((s) => s.id);

  const compiledLayout = compileLayout({
    contentPlan: project.contentPlan,
    sectionOrder,
    canvasPreset: project.canvasPreset,
  });

  return updateProject(id, { compiledLayout });
}
