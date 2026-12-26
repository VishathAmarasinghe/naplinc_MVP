import { Router } from "express";

import { requireAction } from "../workspaces/requireAction";
import { workspaceBrandKitsController } from "./workspaceBrandKits.controller";

export const workspaceBrandKitsRoutes = Router({ mergeParams: true });

workspaceBrandKitsRoutes.get("/", requireAction("workspace.read"), (req, res) =>
  workspaceBrandKitsController.list(req, res),
);
workspaceBrandKitsRoutes.post("/", requireAction("brandKits.manage"), (req, res) =>
  workspaceBrandKitsController.create(req, res),
);
workspaceBrandKitsRoutes.patch("/:brandKitId", requireAction("brandKits.manage"), (req, res) =>
  workspaceBrandKitsController.update(req, res),
);
workspaceBrandKitsRoutes.delete("/:brandKitId", requireAction("brandKits.manage"), (req, res) =>
  workspaceBrandKitsController.remove(req, res),
);
