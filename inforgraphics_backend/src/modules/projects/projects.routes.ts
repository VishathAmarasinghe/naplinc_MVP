import { Router } from "express";
import { z } from "zod";
import { canvasPresetSchema } from "../../types/canvas";
import { contentPlanSchema } from "../../types/contentPlan";
import { compileLayout } from "../layoutEngine/compile";
import { runContentPlanner } from "../agents/contentPlanner/graph";
import { runContentStrategist } from "../agents/contentStrategist";
import { userBriefSchema } from "../agents/contentStrategist/schemas/strategistHandoff.schema";
import * as projectsService from "./projects.service";

const router = Router();

const createSchema = z.object({
  title: z.string().min(1).max(200),
  canvasPreset: canvasPresetSchema.default("linkedin_1_1"),
  brief: z.string().optional(),
});

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  canvasPreset: canvasPresetSchema.optional(),
  brief: z.string().optional(),
  contentPlan: contentPlanSchema.optional(),
  sectionOrder: z.array(z.string()).optional(),
});

const generatePlanSchema = z.object({
  topic: z.string().min(1),
  audience: z.string().optional(),
  tone: z.string().optional(),
  bullets: z.array(z.string()).optional(),
});

const compileSchema = z.object({
  contentPlan: contentPlanSchema,
  sectionOrder: z.array(z.string()),
  canvasPreset: canvasPresetSchema,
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

router.post("/compile", async (req, res, next) => {
  try {
    const body = compileSchema.parse(req.body);
    const compiledLayout = compileLayout(body);
    res.json({ compiledLayout });
  } catch (e) {
    next(e);
  }
});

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

    const project = await projectsService.updateProject(req.params.id, {
      title: result.handoff.title,
      brief: body.topic,
    });

    res.json({
      project,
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

    const { contentPlan, warning } = await runContentPlanner(body);
    const sectionOrder = contentPlan.sections.map((s) => s.id);
    const compiledLayout = compileLayout({
      contentPlan,
      sectionOrder,
      canvasPreset: existing.canvasPreset,
    });

    const project = await projectsService.updateProject(req.params.id, {
      title: contentPlan.title,
      brief: body.topic,
      contentPlan,
      sectionOrder,
      compiledLayout,
    });

    res.json({ project, warning });
  } catch (e) {
    next(e);
  }
});

router.post("/:id/recompile", async (req, res, next) => {
  try {
    const project = await projectsService.recompileProject(req.params.id);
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
