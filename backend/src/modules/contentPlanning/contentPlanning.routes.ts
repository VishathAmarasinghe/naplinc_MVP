import { Router } from "express";
import { contentPlanningController } from "./contentPlanning.controller";
import { planEditChatController } from "./planEditChat/planEditChat.controller";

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
contentPlanningRoutes.post("/ops/reset-running-runs", (req, res) =>
  contentPlanningController.resetRunningRuns(req, res)
);
contentPlanningRoutes.post("/:planId/chat/sessions", (req, res) =>
  planEditChatController.createChatSession(req, res)
);
contentPlanningRoutes.get("/:planId/chat/sessions", (req, res) =>
  planEditChatController.listChatSessions(req, res)
);
contentPlanningRoutes.get("/:planId/chat/sessions/:sessionId", (req, res) =>
  planEditChatController.getChatSession(req, res)
);
contentPlanningRoutes.post("/:planId/chat/sessions/:sessionId/runs/stream", (req, res) =>
  planEditChatController.streamChatRun(req, res)
);
contentPlanningRoutes.post("/:planId/chat/runs/:runId/confirm", (req, res) =>
  planEditChatController.confirmChatRun(req, res)
);
contentPlanningRoutes.post("/:planId/chat/runs/:runId/decline", (req, res) =>
  planEditChatController.declineChatRun(req, res)
);
contentPlanningRoutes.get("/:planId", (req, res) =>
  contentPlanningController.getPlan(req, res)
);
contentPlanningRoutes.delete("/:planId", (req, res) =>
  contentPlanningController.deletePlan(req, res)
);
contentPlanningRoutes.patch("/:planId/status", (req, res) =>
  contentPlanningController.updatePlanStatus(req, res)
);
contentPlanningRoutes.patch("/:planId/manual", (req, res) =>
  contentPlanningController.updatePlanManual(req, res)
);
contentPlanningRoutes.post("/:planId/runs", (req, res) =>
  contentPlanningController.createRun(req, res)
);
contentPlanningRoutes.post("/:planId/runs/stream", (req, res) =>
  contentPlanningController.createRunStream(req, res)
);
contentPlanningRoutes.post("/:planId/runs/stream-agent2", (req, res) =>
  contentPlanningController.createRunStreamAgent2(req, res)
);
contentPlanningRoutes.get("/:planId/runs/:runId", (req, res) =>
  contentPlanningController.getRun(req, res)
);
contentPlanningRoutes.get("/:planId/runs/:runId/diagnostics", (req, res) =>
  contentPlanningController.getRunDiagnostics(req, res)
);
