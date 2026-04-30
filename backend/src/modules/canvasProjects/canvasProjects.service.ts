import prisma from "../../shared/database/prisma";
import { workspacesService } from "../workspaces/workspaces.service";

type CanvasScenePayload = {
  elements: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
};

type ListParams = {
  userId: string;
  workspaceId: string;
  limit?: number;
  cursor?: string;
};

type CreateParams = {
  userId: string;
  workspaceId: string;
  name: string;
  canvasTypeKey: string;
  scene: CanvasScenePayload;
};

type UpdateParams = {
  userId: string;
  workspaceId: string;
  projectId: string;
  scene?: CanvasScenePayload;
  preview?: unknown;
  name?: string;
  canvasTypeKey?: string;
};

export class CanvasProjectsService {
  private sanitizeName(input: string): string {
    const normalized = input.trim();
    if (!normalized) {
      throw new Error("Project name is required");
    }
    if (normalized.length > 160) {
      throw new Error("Project name must be at most 160 characters");
    }
    return normalized;
  }

  private assertScenePayload(scene: unknown): asserts scene is CanvasScenePayload {
    if (!scene || typeof scene !== "object") {
      throw new Error("scene must be an object");
    }
    const candidate = scene as Record<string, unknown>;
    if (!Array.isArray(candidate.elements)) {
      throw new Error("scene.elements must be an array");
    }
  }

  async list({ userId, workspaceId, limit = 20, cursor }: ListParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const normalizedLimit = Math.max(1, Math.min(100, Number(limit) || 20));

    const rows = await prisma.canvasProject.findMany({
      where: { workspaceId },
      take: normalizedLimit + 1,
      ...(cursor
        ? {
            skip: 1,
            cursor: { id: cursor },
          }
        : {}),
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        name: true,
        canvasTypeKey: true,
        preview: true,
        updatedAt: true,
        createdAt: true,
        sceneVersion: true,
      },
    });

    const hasMore = rows.length > normalizedLimit;
    const items = hasMore ? rows.slice(0, normalizedLimit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

    return { items, nextCursor };
  }

  async create({ userId, workspaceId, name, canvasTypeKey, scene }: CreateParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    this.assertScenePayload(scene);
    const nextName = this.sanitizeName(name);
    const nextCanvasTypeKey = canvasTypeKey.trim();
    if (!nextCanvasTypeKey) {
      throw new Error("canvasTypeKey is required");
    }

    return prisma.canvasProject.create({
      data: {
        workspaceId,
        createdById: userId,
        lastEditedById: userId,
        name: nextName,
        canvasTypeKey: nextCanvasTypeKey,
        scene: scene as unknown as object,
      },
    });
  }

  async get(userId: string, workspaceId: string, projectId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const project = await prisma.canvasProject.findFirst({
      where: { id: projectId, workspaceId },
    });
    if (!project) {
      throw new Error("Not found");
    }
    return project;
  }

  async update({
    userId,
    workspaceId,
    projectId,
    scene,
    preview,
    name,
    canvasTypeKey,
  }: UpdateParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const existing = await prisma.canvasProject.findFirst({
      where: { id: projectId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Not found");
    }

    const data: Record<string, unknown> = {
      lastEditedById: userId,
    };

    if (scene !== undefined) {
      this.assertScenePayload(scene);
      data.scene = scene as unknown as object;
      data.sceneVersion = { increment: 1 };
    }
    if (preview !== undefined) {
      data.preview =
        preview && typeof preview === "object"
          ? (preview as Record<string, unknown>)
          : null;
    }
    if (name !== undefined) {
      data.name = this.sanitizeName(name);
    }
    if (canvasTypeKey !== undefined) {
      const nextCanvasTypeKey = canvasTypeKey.trim();
      if (!nextCanvasTypeKey) {
        throw new Error("canvasTypeKey is required");
      }
      data.canvasTypeKey = nextCanvasTypeKey;
    }

    return prisma.canvasProject.update({
      where: { id: projectId },
      data,
    });
  }

  async rename(userId: string, workspaceId: string, projectId: string, name: string) {
    return this.update({
      userId,
      workspaceId,
      projectId,
      name,
    });
  }

  async remove(userId: string, workspaceId: string, projectId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const existing = await prisma.canvasProject.findFirst({
      where: { id: projectId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Not found");
    }
    await prisma.canvasProject.delete({
      where: { id: projectId },
    });
  }
}

export const canvasProjectsService = new CanvasProjectsService();
