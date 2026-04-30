import { Router } from "express";
import { contentPlanningController } from "./contentPlanning.controller";

export const contentPlanningRoutes = Router({ mergeParams: true });

contentPlanningRoutes.get("/", (req, res) =>
  contentPlanningController.listPlans(req, res)
);
contentPlanningRoutes.post("/", (req, res) =>
  contentPlanningController.createPlan(req, res)
);
contentPlanningRoutes.get("/ops/health", (req, res) =>
  contentPlanningController.getOpsHealth(req, res)
);
contentPlanningRoutes.get("/ops/analytics", (req, res) =>
  contentPlanningController.getLearningAnalytics(req, res)
);
contentPlanningRoutes.post("/ops/reindex", (req, res) =>
  contentPlanningController.runKnowledgeReindex(req, res)
);
contentPlanningRoutes.get("/:planId", (req, res) =>
  contentPlanningController.getPlan(req, res)
);
contentPlanningRoutes.post("/:planId/runs", (req, res) =>
  contentPlanningController.createRun(req, res)
);
contentPlanningRoutes.post("/:planId/runs/stream", (req, res) =>
  contentPlanningController.createRunStream(req, res)
);
contentPlanningRoutes.get("/:planId/runs/:runId", (req, res) =>
  contentPlanningController.getRun(req, res)
);
contentPlanningRoutes.get("/:planId/runs/:runId/diagnostics", (req, res) =>
  contentPlanningController.getRunDiagnostics(req, res)
);
