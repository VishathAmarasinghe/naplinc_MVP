import type { Response } from "express";

import { workspaceBrandKitsService } from "./workspaceBrandKits.service";

export class WorkspaceBrandKitsController {
  async list(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      const { limit, cursor } = req.query ?? {};
      const result = await workspaceBrandKitsService.list({
        userId: req.user.id,
        workspaceId,
        limit: typeof limit === "string" ? Number(limit) : undefined,
        cursor: typeof cursor === "string" ? cursor : undefined,
      });
      res.json(result);
    } catch (e: any) {
      const message = e?.message ?? "Failed to list brand kits";
      const status = message === "Forbidden" ? 403 : 400;
      res.status(status).json({ error: message });
    }
  }

  async create(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      const brandKit = await workspaceBrandKitsService.create({
        userId: req.user.id,
        workspaceId,
        profileName: req.body?.profileName,
        profileHandle: req.body?.profileHandle,
        profileImageUrl: req.body?.profileImageUrl,
        primaryFontFamily: req.body?.primaryFontFamily,
        secondaryFontFamily: req.body?.secondaryFontFamily,
        backgroundColor: req.body?.backgroundColor,
        primaryColor: req.body?.primaryColor,
        secondaryColor: req.body?.secondaryColor,
      });
      res.status(201).json({ brandKit });
    } catch (e: any) {
      const message = e?.message ?? "Failed to create brand kit";
      const status = message === "Forbidden" ? 403 : 400;
      res.status(status).json({ error: message });
    }
  }

  async update(req: any, res: Response) {
    try {
      const { workspaceId, brandKitId } = req.params;
      const brandKit = await workspaceBrandKitsService.update({
        userId: req.user.id,
        workspaceId,
        brandKitId,
        profileName: req.body?.profileName,
        profileHandle: req.body?.profileHandle,
        profileImageUrl: req.body?.profileImageUrl,
        primaryFontFamily: req.body?.primaryFontFamily,
        secondaryFontFamily: req.body?.secondaryFontFamily,
        backgroundColor: req.body?.backgroundColor,
        primaryColor: req.body?.primaryColor,
        secondaryColor: req.body?.secondaryColor,
      });
      res.json({ brandKit });
    } catch (e: any) {
      const message = e?.message ?? "Failed to update brand kit";
      const status =
        message === "Forbidden" ? 403 : message === "Not found" ? 404 : 400;
      res.status(status).json({ error: message });
    }
  }

  async remove(req: any, res: Response) {
    try {
      const { workspaceId, brandKitId } = req.params;
      await workspaceBrandKitsService.remove({
        userId: req.user.id,
        workspaceId,
        brandKitId,
      });
      res.status(204).send();
    } catch (e: any) {
      const message = e?.message ?? "Failed to delete brand kit";
      const status =
        message === "Forbidden" ? 403 : message === "Not found" ? 404 : 400;
      res.status(status).json({ error: message });
    }
  }
}

export const workspaceBrandKitsController = new WorkspaceBrandKitsController();
