import { type Request, type Response } from "express";

import { canvasTemplatesService } from "./canvasTemplates.service";

const getAuthUserId = (req: Request) => {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) {
    throw new Error("Unauthorized");
  }
  return user.id;
};

export class CanvasTemplatesController {
  list = async (req: Request, res: Response) => {
    try {
      const workspaceId = req.params.workspaceId;
      const userId = getAuthUserId(req);
      const result = await canvasTemplatesService.list({
        userId,
        workspaceId,
        scope: req.query.scope,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json(result);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  get = async (req: Request, res: Response) => {
    try {
      const template = await canvasTemplatesService.get(
        getAuthUserId(req),
        req.params.workspaceId,
        req.params.templateId,
      );
      res.json(template);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const userId = getAuthUserId(req);
      const workspaceId = req.params.workspaceId;
      const { projectId, name, description, canvasTypeKey, scene, tags, preview } =
        req.body ?? {};
      const template = projectId
        ? await canvasTemplatesService.createFromProject({
            userId,
            workspaceId,
            projectId,
            name,
            description,
            tags,
          })
        : await canvasTemplatesService.createFromScene({
            userId,
            workspaceId,
            name,
            description,
            canvasTypeKey,
            scene,
            tags,
            preview,
          });
      res.status(201).json(template);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const template = await canvasTemplatesService.update({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
        ...req.body,
      });
      res.json(template);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  setVisibility = async (req: Request, res: Response) => {
    try {
      const template = await canvasTemplatesService.setVisibility({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
        visibility: req.body?.visibility,
      });
      res.json(template);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  share = async (req: Request, res: Response) => {
    try {
      const shares = await canvasTemplatesService.share({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
        targetWorkspaceIds: Array.isArray(req.body?.targetWorkspaceIds)
          ? req.body.targetWorkspaceIds
          : [],
      });
      res.json({ items: shares });
    } catch (error) {
      this.handleError(res, error);
    }
  };

  unshare = async (req: Request, res: Response) => {
    try {
      const shares = await canvasTemplatesService.unshare({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
        targetWorkspaceId: req.params.targetWorkspaceId,
      });
      res.json({ items: shares });
    } catch (error) {
      this.handleError(res, error);
    }
  };

  apply = async (req: Request, res: Response) => {
    try {
      const project = await canvasTemplatesService.applyTemplate({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
        projectName: typeof req.body?.projectName === "string" ? req.body.projectName : undefined,
      });
      res.status(201).json(project);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  publish = async (req: Request, res: Response) => {
    try {
      const template = await canvasTemplatesService.publish({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
        name: req.body?.name,
        description: req.body?.description,
        canvasTypeKey: req.body?.canvasTypeKey,
        area: req.body?.area,
      });
      res.json(template);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  unpublish = async (req: Request, res: Response) => {
    try {
      const template = await canvasTemplatesService.unpublish({
        userId: getAuthUserId(req),
        workspaceId: req.params.workspaceId,
        templateId: req.params.templateId,
      });
      res.json(template);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  listPublished = async (req: Request, res: Response) => {
    try {
      const result = await canvasTemplatesService.listPublished({
        search: req.query.search,
        canvasTypeKey: req.query.canvasTypeKey,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json(result);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  private handleError(res: Response, error: unknown) {
    const message = error instanceof Error ? error.message : "Request failed";
    if (message === "Unauthorized") {
      res.status(401).json({ message });
      return;
    }
    if (message === "Not found") {
      res.status(404).json({ message });
      return;
    }
    res.status(400).json({ message });
  }
}

export const canvasTemplatesController = new CanvasTemplatesController();
