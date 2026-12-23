import { Router } from "express";

const LEGACY_MESSAGE =
  "The 12×24 LayoutDocument grid pipeline was retired (Phase R4). " +
  "Use POST /api/agents-v2/pipeline/compile/run/stream or " +
  "POST /api/projects/:id/generate/design for HTML template composition.";

/** All routes respond 410 — legacy grid / layout-compiler APIs. */
export const legacyGridRetiredRouter = Router();

legacyGridRetiredRouter.all("*", (_req, res) => {
  res.status(410).json({
    error: "LEGACY_GRID_RETIRED",
    message: LEGACY_MESSAGE,
  });
});
