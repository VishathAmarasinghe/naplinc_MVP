import { Router } from "express";
import { canvasProjectsController } from "./canvasProjects.controller";

const router = Router({ mergeParams: true });

router.get("/", (req, res) => canvasProjectsController.list(req, res));
router.post("/", (req, res) => canvasProjectsController.create(req, res));
router.get("/:projectId", (req, res) => canvasProjectsController.get(req, res));
router.patch("/:projectId", (req, res) => canvasProjectsController.update(req, res));
router.patch("/:projectId/name", (req, res) =>
  canvasProjectsController.rename(req, res),
);
router.delete("/:projectId", (req, res) =>
  canvasProjectsController.remove(req, res),
);

export default router;
