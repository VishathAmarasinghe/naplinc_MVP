import { Router } from "express";
import { z } from "zod";
import { canvasPresetSchema } from "../../types/canvas";
import { contentPlanSchema } from "../../types/contentPlan";
import { runContentStrategist } from "../agents/contentStrategist";
import { legacyGridRetiredRouter } from "../../middleware/legacyGridRetired";
import { userBriefSchema } from "../agents/contentStrategist/schemas/strategistHandoff.schema";
import { streamPostDesignPipeline } from "../agentsV2/bodyComposer/streamPostDesignPipeline";
import * as projectsService from "./projects.service";

const router = Router();

const createSchema = z.object({
  title: z.string().min(1).max(200),
  canvasPreset: canvasPresetSchema.default("linkedin_1_1"),
  brief: z.string().optional(),
});

const composedDocumentSchema = z.object({
  html: z.string(),
  css: z.string(),
});

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  canvasPreset: canvasPresetSchema.optional(),
  brief: z.string().optional(),
  contentPlan: contentPlanSchema.optional(),
  postDesign: z.record(z.unknown()).optional(),
  composedDocument: composedDocumentSchema.optional(),
  sectionOrder: z.array(z.string()).optional(),
});

const generatePlanSchema = z.object({
  topic: z.string().min(1),
  audience: z.string().optional(),
  tone: z.string().optional(),
  bullets: z.array(z.string()).optional(),
});

router.get("/", async (_req, res, next) => {
  try {
    const projects = await projectsService.listProjects();
    res.json({ projects });
  } catch (e) {
    next(e);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const body = createSchema.parse(req.body);
    const project = await projectsService.createProject(body);
    res.status(201).json({ project });
  } catch (e) {
    next(e);
  }
});

router.use("/compile", legacyGridRetiredRouter);

router.get("/:id", async (req, res, next) => {
  try {
    const project = await projectsService.getProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ project });
  } catch (e) {
    next(e);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const body = updateSchema.parse(req.body);
    const project = await projectsService.updateProject(req.params.id, body);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ project });
  } catch (e) {
    next(e);
  }
});

router.post("/:id/generate/handoff", async (req, res, next) => {
  try {
    const body = userBriefSchema.parse(req.body);
    const existing = await projectsService.getProject(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const result = await runContentStrategist({
      ...body,
      canvasPreset: body.canvasPreset ?? existing.canvasPreset,
    });

    const sectionOrder = result.contentPlan.sections.map((s) => s.id);
    const project = await projectsService.updateProject(req.params.id, {
      title: result.contentPlan.title,
      brief: body.topic,
      contentPlan: result.contentPlan,
      sectionOrder,
    });

    res.json({
      project,
      contentPlan: result.contentPlan,
      handoff: result.handoff,
      chatSummary: result.chatSummary,
      warning: result.warning,
      usedFallback: result.usedFallback,
    });
  } catch (e) {
    next(e);
  }
});

router.post("/:id/generate/plan", async (req, res, next) => {
  try {
    const body = generatePlanSchema.parse(req.body);
    const existing = await projectsService.getProject(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const result = await runContentStrategist({
      ...body,
      canvasPreset: existing.canvasPreset,
    });
    const { contentPlan } = result;
    const sectionOrder = contentPlan.sections.map((s) => s.id);

    const project = await projectsService.updateProject(req.params.id, {
      title: contentPlan.title,
      brief: body.topic,
      contentPlan,
      sectionOrder,
    });

    res.json({
      project,
      contentPlan,
      warning: result.warning,
      usedFallback: result.usedFallback,
    });
  } catch (e) {
    next(e);
  }
});

router.post("/:id/generate/design", async (req, res, next) => {
  try {
    const body = generatePlanSchema.parse(req.body);
    const existing = await projectsService.getProject(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const result = await streamPostDesignPipeline({
      brief: {
        topic: body.topic,
        audience: body.audience,
        tone: body.tone,
        bullets: body.bullets,
        canvasPreset: existing.canvasPreset,
      },
      send: () => {
        /* non-streaming save path */
      },
    });

    const sectionOrder = result.contentPlan.sections.map((s) => s.id);
    const project = await projectsService.updateProject(req.params.id, {
      title: result.contentPlan.title,
      brief: body.topic,
      contentPlan: result.contentPlan,
      postDesign: result.postDesign as Record<string, unknown>,
      composedDocument: result.document,
      sectionOrder,
    });

    res.json({
      project,
      contentPlan: result.contentPlan,
      postDesign: result.postDesign,
      composedDocument: result.document,
      usedFallback: result.usedFallback,
      warning: result.warning,
    });
  } catch (e) {
    next(e);
  }
});

router.post("/:id/recompose", async (req, res, next) => {
  try {
    const project = await projectsService.recomposeProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ project });
  } catch (e) {
    next(e);
  }
});

router.post("/:id/recompile", async (req, res, next) => {
  try {
    const project = await projectsService.recomposeProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ project });
  } catch (e) {
    next(e);
  }
});

export default router;
