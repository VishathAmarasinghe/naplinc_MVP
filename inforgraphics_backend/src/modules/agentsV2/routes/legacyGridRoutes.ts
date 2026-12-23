import { Router } from "express";

const message =
  "The 12×24 LayoutDocument grid pipeline was retired (Phase R4). " +
  "Use POST /api/agents-v2/pipeline/compile/run/stream instead.";

export const legacyGridAgentsV2Router = Router();

legacyGridAgentsV2Router.all("*", (_req, res) => {
  res.status(410).json({ error: "LEGACY_GRID_RETIRED", message });
});
