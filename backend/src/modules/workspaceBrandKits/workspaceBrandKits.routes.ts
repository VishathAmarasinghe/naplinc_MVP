import { Router } from "express";

import { workspaceBrandKitsController } from "./workspaceBrandKits.controller";

export const workspaceBrandKitsRoutes = Router({ mergeParams: true });

workspaceBrandKitsRoutes.get("/", (req, res) =>
  workspaceBrandKitsController.list(req, res),
);
workspaceBrandKitsRoutes.post("/", (req, res) =>
  workspaceBrandKitsController.create(req, res),
);
workspaceBrandKitsRoutes.patch("/:brandKitId", (req, res) =>
  workspaceBrandKitsController.update(req, res),
);
workspaceBrandKitsRoutes.delete("/:brandKitId", (req, res) =>
  workspaceBrandKitsController.remove(req, res),
);
