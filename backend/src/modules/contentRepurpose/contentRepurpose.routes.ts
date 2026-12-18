import { Router } from "express";
import { workspaceAssetUploadMiddleware } from "../../shared/uploads/workspaceAssetUpload";
import { contentRepurposeController } from "./contentRepurpose.controller";

const router = Router({ mergeParams: true });

router.post("/sessions", (req, res) => contentRepurposeController.createSession(req, res));
router.get("/sessions/overview/stream", (req, res) =>
  contentRepurposeController.streamSessionOverview(req, res)
);
router.get("/sessions/overview", (req, res) =>
  contentRepurposeController.listSessionOverview(req, res)
);
router.get("/sessions/active", (req, res) => contentRepurposeController.listActiveSessions(req, res));
router.get("/sessions/:sessionId", (req, res) => contentRepurposeController.getSession(req, res));
router.delete("/sessions/:sessionId", (req, res) =>
  contentRepurposeController.deleteSession(req, res)
);
router.get("/sessions/:sessionId/understanding", (req, res) =>
  contentRepurposeController.getUnderstanding(req, res)
);
router.patch("/sessions/:sessionId/brief", (req, res) =>
  contentRepurposeController.updateBrief(req, res)
);
router.post("/sessions/:sessionId/urls", (req, res) =>
  contentRepurposeController.addWebUrls(req, res)
);
router.post("/sessions/:sessionId/notes", (req, res) =>
  contentRepurposeController.addNotes(req, res)
);
router.post(
  "/sessions/:sessionId/files",
  workspaceAssetUploadMiddleware,
  (req, res) => contentRepurposeController.uploadFile(req, res)
);
router.post("/sessions/:sessionId/analyze", (req, res) =>
  contentRepurposeController.startAnalyze(req, res)
);
router.get("/sessions/:sessionId/analyze/stream", (req, res) =>
  contentRepurposeController.streamAnalyze(req, res)
);
router.post("/sessions/:sessionId/chat", (req, res) => contentRepurposeController.chat(req, res));
router.post("/sessions/:sessionId/chat/stream", (req, res) =>
  contentRepurposeController.streamChat(req, res)
);
router.post("/sessions/:sessionId/generate/stream", (req, res) =>
  contentRepurposeController.streamGenerate(req, res)
);

export default router;
