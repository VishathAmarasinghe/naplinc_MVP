import type { Request, Response } from "express";

import { publicUrlForWorkspaceAssetFile } from "../../shared/uploads/workspaceAssetUpload";
import { workspaceUploadsService } from "./workspaceUploads.service";

function parseOptionalNumber(value: unknown): number | undefined {
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

export class WorkspaceUploadsController {
  async upload(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      const file = req.file as Express.Multer.File | undefined;
      if (!file) {
        return res
          .status(400)
          .json({ error: "Asset file is required (multipart field name: file)." });
      }
      const width = parseOptionalNumber(req.body?.width);
      const height = parseOptionalNumber(req.body?.height);
      const asset = await workspaceUploadsService.create({
        userId: req.user.id,
        workspaceId,
        url: publicUrlForWorkspaceAssetFile(file.filename),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        width,
        height,
      });
      res.status(201).json({ asset });
    } catch (e: any) {
      const message = e?.message ?? "Upload failed";
      const status = message === "Forbidden" ? 403 : 400;
      res.status(status).json({ error: message });
    }
  }

  async list(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      const { limit, cursor } = req.query ?? {};
      const result = await workspaceUploadsService.list({
        userId: req.user.id,
        workspaceId,
        limit: typeof limit === "string" ? Number(limit) : undefined,
        cursor: typeof cursor === "string" ? cursor : undefined,
      });
      res.json(result);
    } catch (e: any) {
      const message = e?.message ?? "Failed to list uploads";
      const status = message === "Forbidden" ? 403 : 400;
      res.status(status).json({ error: message });
    }
  }
}

export const workspaceUploadsController = new WorkspaceUploadsController();
