import prisma from "../../shared/database/prisma";
import { workspacesService } from "../workspaces/workspaces.service";
import {
  sanitizeFontFamily,
  sanitizeHexColor,
  sanitizeProfileHandle,
  sanitizeProfileImageUrl,
  sanitizeProfileName,
} from "./workspaceBrandKits.validation";

type ListParams = {
  userId: string;
  workspaceId: string;
  limit?: number;
  cursor?: string;
};

export class WorkspaceBrandKitsService {
  private getBrandKitDelegate() {
    const delegate = (prisma as any).workspaceBrandKit;
    if (!delegate) {
      throw new Error(
        "Workspace brand kits model is unavailable. Run `npx prisma generate` and restart the backend.",
      );
    }
    return delegate as {
      findMany: (args: any) => Promise<any[]>;
      create: (args: any) => Promise<any>;
      findFirst: (args: any) => Promise<any | null>;
      update: (args: any) => Promise<any>;
      delete: (args: any) => Promise<any>;
    };
  }

  async list(params: ListParams) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const normalizedLimit = Math.max(1, Math.min(50, Number(params.limit) || 20));
    const brandKits = this.getBrandKitDelegate();
    const rows = await brandKits.findMany({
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

  async create(params: {
    userId: string;
    workspaceId: string;
    profileName: unknown;
    profileHandle?: unknown;
    profileImageUrl?: unknown;
    primaryFontFamily: unknown;
    secondaryFontFamily: unknown;
    backgroundColor: unknown;
    primaryColor: unknown;
    secondaryColor: unknown;
  }) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const brandKits = this.getBrandKitDelegate();
    return brandKits.create({
      data: {
        workspaceId: params.workspaceId,
        createdById: params.userId,
        profileName: sanitizeProfileName(params.profileName),
        profileHandle: sanitizeProfileHandle(params.profileHandle),
        profileImageUrl: sanitizeProfileImageUrl(params.profileImageUrl),
        primaryFontFamily: sanitizeFontFamily(
          params.primaryFontFamily,
          "primaryFontFamily",
        ),
        secondaryFontFamily: sanitizeFontFamily(
          params.secondaryFontFamily,
          "secondaryFontFamily",
        ),
        backgroundColor: sanitizeHexColor(params.backgroundColor, "backgroundColor"),
        primaryColor: sanitizeHexColor(params.primaryColor, "primaryColor"),
        secondaryColor: sanitizeHexColor(params.secondaryColor, "secondaryColor"),
      },
    });
  }

  async update(params: {
    userId: string;
    workspaceId: string;
    brandKitId: string;
    profileName?: unknown;
    profileHandle?: unknown;
    profileImageUrl?: unknown;
    primaryFontFamily?: unknown;
    secondaryFontFamily?: unknown;
    backgroundColor?: unknown;
    primaryColor?: unknown;
    secondaryColor?: unknown;
  }) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const brandKits = this.getBrandKitDelegate();
    const existing = await brandKits.findFirst({
      where: { id: params.brandKitId, workspaceId: params.workspaceId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Not found");
    }

    const data: Record<string, unknown> = {};
    if (params.profileName !== undefined) {
      data.profileName = sanitizeProfileName(params.profileName);
    }
    if (params.profileHandle !== undefined) {
      data.profileHandle = sanitizeProfileHandle(params.profileHandle);
    }
    if (params.profileImageUrl !== undefined) {
      data.profileImageUrl = sanitizeProfileImageUrl(params.profileImageUrl);
    }
    if (params.primaryFontFamily !== undefined) {
      data.primaryFontFamily = sanitizeFontFamily(
        params.primaryFontFamily,
        "primaryFontFamily",
      );
    }
    if (params.secondaryFontFamily !== undefined) {
      data.secondaryFontFamily = sanitizeFontFamily(
        params.secondaryFontFamily,
        "secondaryFontFamily",
      );
    }
    if (params.backgroundColor !== undefined) {
      data.backgroundColor = sanitizeHexColor(
        params.backgroundColor,
        "backgroundColor",
      );
    }
    if (params.primaryColor !== undefined) {
      data.primaryColor = sanitizeHexColor(params.primaryColor, "primaryColor");
    }
    if (params.secondaryColor !== undefined) {
      data.secondaryColor = sanitizeHexColor(
        params.secondaryColor,
        "secondaryColor",
      );
    }

    return brandKits.update({
      where: { id: params.brandKitId },
      data,
    });
  }

  async remove(params: { userId: string; workspaceId: string; brandKitId: string }) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const brandKits = this.getBrandKitDelegate();
    const existing = await brandKits.findFirst({
      where: { id: params.brandKitId, workspaceId: params.workspaceId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Not found");
    }
    await brandKits.delete({
      where: { id: params.brandKitId },
    });
  }
}

export const workspaceBrandKitsService = new WorkspaceBrandKitsService();
