import {
  CanvasTemplatePublishStatus,
  Prisma,
  CanvasTemplateVisibility,
} from "@prisma/client";

import prisma from "../../shared/database/prisma";
import { canvasProjectsService } from "../canvasProjects/canvasProjects.service";
import { workspacesService } from "../workspaces/workspaces.service";
import {
  ensureScenePayload,
  parseLimit,
  parseTemplateVisibility,
  sanitizeCanvasTypeKey,
  sanitizeDescription,
  sanitizeTags,
  sanitizeTemplateName,
  type CanvasScenePayload,
} from "./canvasTemplates.validation";

type Scope = "my" | "workspace" | "shared" | "published";

export class CanvasTemplatesService {
  async createFromScene(params: {
    userId: string;
    workspaceId: string;
    name: unknown;
    description?: unknown;
    canvasTypeKey: unknown;
    scene: unknown;
    tags?: unknown;
    preview?: unknown;
  }) {
    const { userId, workspaceId } = params;
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const name = sanitizeTemplateName(params.name);
    const description = sanitizeDescription(params.description);
    const canvasTypeKey = sanitizeCanvasTypeKey(params.canvasTypeKey);
    const scene = ensureScenePayload(params.scene);
    const tags = sanitizeTags(params.tags);
    const preview =
      params.preview && typeof params.preview === "object"
        ? (params.preview as Prisma.InputJsonValue)
        : undefined;

    return prisma.canvasTemplate.create({
      data: {
        workspaceId,
        ownerUserId: userId,
        name,
        description,
        canvasTypeKey,
        scene: scene as unknown as object,
        preview,
        tags: tags.length ? (tags as unknown as object) : undefined,
        visibility: CanvasTemplateVisibility.PRIVATE,
        publishStatus: CanvasTemplatePublishStatus.DRAFT,
      },
    });
  }

  async createFromProject(params: {
    userId: string;
    workspaceId: string;
    projectId: string;
    name: unknown;
    description?: unknown;
    tags?: unknown;
  }) {
    const project = await canvasProjectsService.get(
      params.userId,
      params.workspaceId,
      params.projectId,
    );
    return this.createFromScene({
      userId: params.userId,
      workspaceId: params.workspaceId,
      name: params.name,
      description: params.description,
      canvasTypeKey: project.canvasTypeKey,
      scene: project.scene,
      tags: params.tags,
      preview:
        project.preview && typeof project.preview === "object"
          ? (project.preview as Record<string, unknown>)
          : undefined,
    });
  }

  async list(params: {
    userId: string;
    workspaceId: string;
    scope?: unknown;
    limit?: unknown;
    cursor?: unknown;
  }) {
    const { userId, workspaceId } = params;
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const scope = (params.scope as Scope | undefined) ?? "my";
    const limit = parseLimit(params.limit, 20);
    const cursor = typeof params.cursor === "string" ? params.cursor : undefined;

    const membershipRows = await prisma.workspaceMember.findMany({
      where: { userId, state: "ACTIVE" },
      select: { workspaceId: true },
    });
    const memberWorkspaceIds = membershipRows.map((row) => row.workspaceId);

    const where =
      scope === "my"
        ? { workspaceId, ownerUserId: userId }
        : scope === "workspace"
          ? {
              workspaceId,
              OR: [
                { visibility: CanvasTemplateVisibility.WORKSPACE },
                { ownerUserId: userId },
              ],
            }
          : scope === "shared"
            ? {
                OR: [
                  {
                    workspaceId: { in: memberWorkspaceIds },
                    visibility: CanvasTemplateVisibility.WORKSPACE,
                  },
                  {
                    shares: {
                      some: {
                        workspaceId: { in: memberWorkspaceIds },
                      },
                    },
                  },
                ],
              }
            : {
                visibility: CanvasTemplateVisibility.PUBLISHED,
                publishStatus: CanvasTemplatePublishStatus.APPROVED,
              };

    const rows = await prisma.canvasTemplate.findMany({
      where,
      take: limit + 1,
      ...(cursor
        ? {
            skip: 1,
            cursor: { id: cursor },
          }
        : {}),
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        workspaceId: true,
        ownerUserId: true,
        owner: {
          select: {
            name: true,
            email: true,
          },
        },
        name: true,
        description: true,
        canvasTypeKey: true,
        preview: true,
        tags: true,
        visibility: true,
        publishStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const hasMore = rows.length > limit;
    const rawItems = hasMore ? rows.slice(0, limit) : rows;
    const items = rawItems.map((row) => ({
      ...row,
      publisherName:
        row.owner?.name?.trim() || row.owner?.email?.split("@")[0] || "Unknown",
    }));
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;
    return { items, nextCursor };
  }

  async get(userId: string, workspaceId: string, templateId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const membershipRows = await prisma.workspaceMember.findMany({
      where: { userId, state: "ACTIVE" },
      select: { workspaceId: true },
    });
    const memberWorkspaceIds = membershipRows.map((row) => row.workspaceId);

    const template = await prisma.canvasTemplate.findFirst({
      where: {
        id: templateId,
        OR: [
          { ownerUserId: userId, workspaceId },
          {
            workspaceId: { in: memberWorkspaceIds },
            visibility: CanvasTemplateVisibility.WORKSPACE,
          },
          {
            shares: {
              some: { workspaceId: { in: memberWorkspaceIds } },
            },
          },
          {
            visibility: CanvasTemplateVisibility.PUBLISHED,
            publishStatus: CanvasTemplatePublishStatus.APPROVED,
          },
        ],
      },
    });
    if (!template) {
      throw new Error("Not found");
    }
    return template;
  }

  async update(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
    name?: unknown;
    description?: unknown;
    canvasTypeKey?: unknown;
    scene?: unknown;
    tags?: unknown;
    preview?: unknown;
  }) {
    const { userId, workspaceId, templateId } = params;
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const existing = await prisma.canvasTemplate.findFirst({
      where: { id: templateId, workspaceId, ownerUserId: userId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Not found");
    }

    const data: Record<string, unknown> = {};
    if (params.name !== undefined) {
      data.name = sanitizeTemplateName(params.name);
    }
    if (params.description !== undefined) {
      data.description = sanitizeDescription(params.description);
    }
    if (params.canvasTypeKey !== undefined) {
      data.canvasTypeKey = sanitizeCanvasTypeKey(params.canvasTypeKey);
    }
    if (params.scene !== undefined) {
      const scene = ensureScenePayload(params.scene);
      data.scene = scene as unknown as object;
    }
    if (params.tags !== undefined) {
      const tags = sanitizeTags(params.tags);
      data.tags = tags.length ? (tags as unknown as object) : null;
    }
    if (params.preview !== undefined) {
      data.preview =
        params.preview && typeof params.preview === "object"
          ? (params.preview as Record<string, unknown>)
          : null;
    }

    return prisma.canvasTemplate.update({
      where: { id: templateId },
      data,
    });
  }

  async setVisibility(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
    visibility: unknown;
  }) {
    const visibility = parseTemplateVisibility(params.visibility);
    const template = await this.update({
      userId: params.userId,
      workspaceId: params.workspaceId,
      templateId: params.templateId,
    });
    const data: Record<string, unknown> = { visibility };
    if (visibility === CanvasTemplateVisibility.PUBLISHED) {
      data.publishStatus = CanvasTemplatePublishStatus.PENDING;
    }
    return prisma.canvasTemplate.update({
      where: { id: template.id },
      data,
    });
  }

  async share(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
    targetWorkspaceIds: string[];
  }) {
    const { userId, workspaceId, templateId } = params;
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const template = await prisma.canvasTemplate.findFirst({
      where: { id: templateId, workspaceId, ownerUserId: userId },
      select: { id: true },
    });
    if (!template) {
      throw new Error("Not found");
    }
    const uniqueTargets = [...new Set(params.targetWorkspaceIds)].filter(Boolean);
    if (!uniqueTargets.length) {
      throw new Error("targetWorkspaceIds is required");
    }
    for (const targetWorkspaceId of uniqueTargets) {
      await workspacesService.assertWorkspaceAccess(userId, targetWorkspaceId);
    }

    await prisma.$transaction(
      uniqueTargets.map((targetWorkspaceId) =>
        prisma.canvasTemplateWorkspaceShare.upsert({
          where: {
            templateId_workspaceId: {
              templateId,
              workspaceId: targetWorkspaceId,
            },
          },
          create: {
            templateId,
            workspaceId: targetWorkspaceId,
            sharedByUserId: userId,
          },
          update: {
            sharedByUserId: userId,
          },
        }),
      ),
    );
    return this.getShares(userId, workspaceId, templateId);
  }

  async unshare(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
    targetWorkspaceId: string;
  }) {
    const { userId, workspaceId, templateId, targetWorkspaceId } = params;
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const template = await prisma.canvasTemplate.findFirst({
      where: { id: templateId, workspaceId, ownerUserId: userId },
      select: { id: true },
    });
    if (!template) {
      throw new Error("Not found");
    }
    await prisma.canvasTemplateWorkspaceShare.deleteMany({
      where: { templateId, workspaceId: targetWorkspaceId },
    });
    return this.getShares(userId, workspaceId, templateId);
  }

  async getShares(userId: string, workspaceId: string, templateId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const template = await prisma.canvasTemplate.findFirst({
      where: { id: templateId, workspaceId, ownerUserId: userId },
      include: {
        shares: {
          include: {
            workspace: {
              select: { id: true, name: true },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!template) {
      throw new Error("Not found");
    }
    return template.shares.map((share) => ({
      workspaceId: share.workspaceId,
      workspaceName: share.workspace.name,
      createdAt: share.createdAt,
    }));
  }

  async publish(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
    name?: unknown;
    description?: unknown;
    canvasTypeKey?: unknown;
    area?: unknown;
  }) {
    const area =
      typeof params.area === "string" && params.area.trim()
        ? params.area.trim()
        : null;
    const template = await this.update({
      userId: params.userId,
      workspaceId: params.workspaceId,
      templateId: params.templateId,
      ...(params.name !== undefined ? { name: params.name } : {}),
      ...(params.description !== undefined
        ? { description: params.description }
        : {}),
      ...(params.canvasTypeKey !== undefined
        ? { canvasTypeKey: params.canvasTypeKey }
        : {}),
      ...(area ? { tags: [area] } : {}),
    });
    return prisma.canvasTemplate.update({
      where: { id: template.id },
      data: {
        visibility: CanvasTemplateVisibility.PUBLISHED,
        publishStatus: CanvasTemplatePublishStatus.APPROVED,
      },
    });
  }

  async unpublish(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
  }) {
    const template = await this.update({
      userId: params.userId,
      workspaceId: params.workspaceId,
      templateId: params.templateId,
    });
    return prisma.canvasTemplate.update({
      where: { id: template.id },
      data: {
        visibility: CanvasTemplateVisibility.PRIVATE,
        publishStatus: CanvasTemplatePublishStatus.DRAFT,
      },
    });
  }

  async listPublished(params: {
    search?: unknown;
    canvasTypeKey?: unknown;
    limit?: unknown;
    cursor?: unknown;
  }) {
    const limit = parseLimit(params.limit, 20);
    const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
    const search = typeof params.search === "string" ? params.search.trim() : "";
    const canvasTypeKey =
      typeof params.canvasTypeKey === "string"
        ? params.canvasTypeKey.trim()
        : "";

    const rows = await prisma.canvasTemplate.findMany({
      where: {
        visibility: CanvasTemplateVisibility.PUBLISHED,
        publishStatus: CanvasTemplatePublishStatus.APPROVED,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(canvasTypeKey ? { canvasTypeKey } : {}),
      },
      take: limit + 1,
      ...(cursor
        ? {
            skip: 1,
            cursor: { id: cursor },
          }
        : {}),
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        workspaceId: true,
        ownerUserId: true,
        owner: {
          select: {
            name: true,
            email: true,
          },
        },
        name: true,
        description: true,
        canvasTypeKey: true,
        preview: true,
        tags: true,
        visibility: true,
        publishStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const hasMore = rows.length > limit;
    const rawItems = hasMore ? rows.slice(0, limit) : rows;
    const items = rawItems.map((row) => ({
      ...row,
      publisherName:
        row.owner?.name?.trim() || row.owner?.email?.split("@")[0] || "Unknown",
    }));
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;
    return { items, nextCursor };
  }

  async applyTemplate(params: {
    userId: string;
    workspaceId: string;
    templateId: string;
    projectName?: string;
  }) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const template = await this.get(params.userId, params.workspaceId, params.templateId);
    const scene = ensureScenePayload(template.scene);
    const project = await canvasProjectsService.create({
      userId: params.userId,
      workspaceId: params.workspaceId,
      name: params.projectName && params.projectName.trim()
        ? params.projectName.trim()
        : `${template.name} copy`,
      canvasTypeKey: template.canvasTypeKey,
      scene,
    });

    await prisma.canvasTemplateUsage.create({
      data: {
        templateId: template.id,
        projectId: project.id,
        usedByUserId: params.userId,
        workspaceId: params.workspaceId,
      },
    });

    return project;
  }
}

export const canvasTemplatesService = new CanvasTemplatesService();
