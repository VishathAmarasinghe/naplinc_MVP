import { Router } from "express";

import { canvasTemplatesController } from "./canvasTemplates.controller";

export const canvasTemplatesRoutes = Router({ mergeParams: true });

canvasTemplatesRoutes.get("/", canvasTemplatesController.list);
canvasTemplatesRoutes.post("/", canvasTemplatesController.create);
canvasTemplatesRoutes.get("/:templateId", canvasTemplatesController.get);
canvasTemplatesRoutes.patch("/:templateId", canvasTemplatesController.update);
canvasTemplatesRoutes.patch(
  "/:templateId/visibility",
  canvasTemplatesController.setVisibility,
);
canvasTemplatesRoutes.post("/:templateId/share", canvasTemplatesController.share);
canvasTemplatesRoutes.delete(
  "/:templateId/share/:targetWorkspaceId",
  canvasTemplatesController.unshare,
);
canvasTemplatesRoutes.post("/:templateId/apply", canvasTemplatesController.apply);
canvasTemplatesRoutes.post("/:templateId/publish", canvasTemplatesController.publish);
canvasTemplatesRoutes.post("/:templateId/unpublish", canvasTemplatesController.unpublish);

export const publicCanvasTemplatesRoutes = Router();
publicCanvasTemplatesRoutes.get("/published", canvasTemplatesController.listPublished);
