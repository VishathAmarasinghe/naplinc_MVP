import type { Request, Response } from "express";
import { canvasProjectsService } from "./canvasProjects.service";

function errStatus(message: string): number {
  if (message === "Forbidden") return 403;
  if (message === "Not found") return 404;
  if (message.includes("required") || message.includes("must be")) return 400;
  return 400;
}

export class CanvasProjectsController {
  async list(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const { limit, cursor } = req.query as {
        limit?: string;
        cursor?: string;
      };
      const result = await canvasProjectsService.list({
        userId,
        workspaceId,
        limit: limit ? Number(limit) : undefined,
        cursor,
      });
      res.json(result);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to list projects";
      res.status(errStatus(msg)).json({ error: msg });
    }
  }

  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const { name, canvasTypeKey, scene } = req.body ?? {};
      const created = await canvasProjectsService.create({
        userId,
        workspaceId,
        name,
        canvasTypeKey,
        scene,
      });
      res.status(201).json({ project: created });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to create project";
      res.status(errStatus(msg)).json({ error: msg });
    }
  }

  async get(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, projectId } = req.params;
      const project = await canvasProjectsService.get(userId, workspaceId, projectId);
      res.json({ project });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load project";
      res.status(errStatus(msg)).json({ error: msg });
    }
  }

  async update(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, projectId } = req.params;
      const { scene, preview, name, canvasTypeKey } = req.body ?? {};
      const project = await canvasProjectsService.update({
        userId,
        workspaceId,
        projectId,
        scene,
        preview,
        name,
        canvasTypeKey,
      });
      res.json({ project });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to update project";
      res.status(errStatus(msg)).json({ error: msg });
    }
  }

  async rename(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, projectId } = req.params;
      const { name } = req.body ?? {};
      const project = await canvasProjectsService.rename(
        userId,
        workspaceId,
        projectId,
        name,
      );
      res.json({ project });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to rename project";
      res.status(errStatus(msg)).json({ error: msg });
    }
  }

  async remove(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, projectId } = req.params;
      await canvasProjectsService.remove(userId, workspaceId, projectId);
      res.status(204).send();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to remove project";
      res.status(errStatus(msg)).json({ error: msg });
    }
  }
}

export const canvasProjectsController = new CanvasProjectsController();
