import { Router } from "express";
import { z } from "zod";
import { getAgentCanvasContext } from "../../../config/agentCanvasContext";
import { canvasPresetSchema } from "../../../types/canvas";
import {
  filterSvgDiagrams,
  listCardTemplates,
  listFooterTemplates,
  listHeaderTemplates,
  listHtmlDiagramTemplates,
} from "./services/templateCatalog.service";

const router = Router();

const presetQuerySchema = z.object({
  preset: canvasPresetSchema.optional(),
});

/**
 * GET /api/agent-catalog/canvas?preset=linkedin_1_1
 * Demo / debug: AgentCanvasContext for HTML iframe editor.
 */
router.get("/canvas", (req, res, next) => {
  try {
    const { preset } = presetQuerySchema.parse(req.query);
    res.json(getAgentCanvasContext(preset ?? "linkedin_1_1"));
  } catch (e) {
    next(e);
  }
});

router.get("/headers", (req, res, next) => {
  try {
    const group = typeof req.query.group === "string" ? req.query.group : undefined;
    const iconPosition =
      typeof req.query.iconPosition === "string"
        ? req.query.iconPosition
        : undefined;
    const tags =
      typeof req.query.tags === "string"
        ? req.query.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : undefined;
    const limit =
      typeof req.query.limit === "string"
        ? Number.parseInt(req.query.limit, 10)
        : undefined;

    res.json(
      listHeaderTemplates({
        group,
        iconPosition,
        tags,
        limit: Number.isFinite(limit) ? limit : undefined,
      })
    );
  } catch (e) {
    next(e);
  }
});

router.get("/footers", (req, res, next) => {
  try {
    const group = typeof req.query.group === "string" ? req.query.group : undefined;
    const closureIntent =
      typeof req.query.closureIntent === "string"
        ? req.query.closureIntent
        : undefined;
    const visualWeight =
      typeof req.query.visualWeight === "string"
        ? req.query.visualWeight
        : undefined;
    const tags =
      typeof req.query.tags === "string"
        ? req.query.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : undefined;
    const limit =
      typeof req.query.limit === "string"
        ? Number.parseInt(req.query.limit, 10)
        : undefined;

    res.json(
      listFooterTemplates({
        group,
        closureIntent,
        visualWeight,
        tags,
        limit: Number.isFinite(limit) ? limit : undefined,
      })
    );
  } catch (e) {
    next(e);
  }
});

router.get("/cards", (req, res, next) => {
  try {
    const group = typeof req.query.group === "string" ? req.query.group : undefined;
    const infoFormat =
      typeof req.query.infoFormat === "string" ? req.query.infoFormat : undefined;
    const tags =
      typeof req.query.tags === "string"
        ? req.query.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : undefined;
    const limit =
      typeof req.query.limit === "string"
        ? Number.parseInt(req.query.limit, 10)
        : undefined;

    res.json(
      listCardTemplates({
        group,
        infoFormat,
        tags,
        limit: Number.isFinite(limit) ? limit : undefined,
      })
    );
  } catch (e) {
    next(e);
  }
});

router.get("/diagrams", (req, res, next) => {
  try {
    const diagramType =
      typeof req.query.diagramType === "string" ? req.query.diagramType : undefined;
    const diagramCategory =
      typeof req.query.diagramCategory === "string"
        ? req.query.diagramCategory
        : undefined;
    const group = typeof req.query.group === "string" ? req.query.group : undefined;
    const limit =
      typeof req.query.limit === "string"
        ? Number.parseInt(req.query.limit, 10)
        : undefined;

    res.json(
      listHtmlDiagramTemplates({
        diagramType,
        diagramCategory,
        group,
        limit: Number.isFinite(limit) ? limit : undefined,
      })
    );
  } catch (e) {
    next(e);
  }
});

router.get("/svg-diagrams", (req, res, next) => {
  try {
    const diagramType =
      typeof req.query.diagramType === "string" ? req.query.diagramType : undefined;
    const category =
      typeof req.query.category === "string" ? req.query.category : undefined;
    const orientation =
      typeof req.query.orientation === "string" ? req.query.orientation : undefined;
    const hasIcons =
      req.query.hasIcons === "true"
        ? true
        : req.query.hasIcons === "false"
          ? false
          : undefined;
    const limit =
      typeof req.query.limit === "string"
        ? Number.parseInt(req.query.limit, 10)
        : undefined;

    res.json(
      filterSvgDiagrams({
        diagramType,
        category,
        orientation: orientation as "horizontal" | "vertical" | undefined,
        hasIcons,
        limit: Number.isFinite(limit) ? limit : undefined,
      })
    );
  } catch (e) {
    next(e);
  }
});

/** GET /api/agent-catalog/summary — catalog counts */
router.get("/summary", (_req, res, next) => {
  try {
    res.json({
      canvas: getAgentCanvasContext("linkedin_1_1"),
      headers: listHeaderTemplates({ limit: 1 }),
      footers: listFooterTemplates({ limit: 1 }),
      cards: listCardTemplates({ limit: 1 }),
      htmlDiagrams: listHtmlDiagramTemplates({ limit: 1 }),
      svgDiagrams: filterSvgDiagrams({ limit: 1 }),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
