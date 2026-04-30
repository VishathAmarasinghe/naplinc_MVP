import prisma from "../../shared/database/prisma";
import { workspacesService } from "../workspaces/workspaces.service";

type CreateParams = {
  userId: string;
  workspaceId: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
};

type ListParams = {
  userId: string;
  workspaceId: string;
  limit?: number;
  cursor?: string;
};

export class WorkspaceUploadsService {
  private getUploadAssetDelegate() {
    const delegate =
      (prisma as any).workspaceUploadAsset ?? (prisma as any).workspaceUploadAssets;

    if (!delegate) {
      throw new Error(
        "Workspace uploads model is unavailable. Run `npx prisma generate` and restart the backend.",
      );
    }

    return delegate as {
      create: (args: any) => Promise<any>;
      findMany: (args: any) => Promise<any[]>;
    };
  }

  async create(params: CreateParams) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const uploadAssets = this.getUploadAssetDelegate();
    return uploadAssets.create({
      data: {
        workspaceId: params.workspaceId,
        createdById: params.userId,
        url: params.url,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        width: params.width ?? null,
        height: params.height ?? null,
      },
    });
  }

  async list(params: ListParams) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const normalizedLimit = Math.max(1, Math.min(50, Number(params.limit) || 10));
    const uploadAssets = this.getUploadAssetDelegate();
    const rows = await uploadAssets.findMany({
      where: { workspaceId: params.workspaceId },
      take: normalizedLimit + 1,
      ...(params.cursor
        ? {
            skip: 1,
            cursor: { id: params.cursor },
          }
        : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const hasMore = rows.length > normalizedLimit;
    const items = hasMore ? rows.slice(0, normalizedLimit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;
    return { items, nextCursor };
  }
}

export const workspaceUploadsService = new WorkspaceUploadsService();
