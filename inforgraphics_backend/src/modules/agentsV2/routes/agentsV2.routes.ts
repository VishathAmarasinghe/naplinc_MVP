import { Router } from "express";
import {
  bindSseClientDisconnectAbort,
  initSseResponse,
  writeSse,
} from "../../../lib/sse";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";
import { userBriefSchema } from "../shared/contracts/userBrief.schema";
import { runStrategyPipeline } from "../strategyAgent/runStrategyPipeline";
import { streamStrategyPipeline } from "../strategyAgent/streamStrategyPipeline";
import {
  runPipelineCompileFromBrief,
  streamFullCompilePipeline,
} from "../spatialCompiler/streamCompilePipeline";
import { legacyGridAgentsV2Router } from "./legacyGridRoutes";
import strategyInterviewRoutes from "../strategyAgent/routes/strategyInterview.routes";

const router = Router();

router.use("/strategy", strategyInterviewRoutes);

router.get("/health", (_req, res) => {
  res.json({
    version: 2,
    agents: ["contentStrategist", "bodyComposer", "compose"],
    pipeline: "post-design",
    status: "ok",
  });
});

/**
 * POST /api/agents-v2/strategy/run
 */
router.post("/strategy/run", async (req, res, next) => {
  try {
    const brief = userBriefSchema.parse(req.body);
    const result = await runStrategyPipeline(brief);
    res.json({
      requestId: result.requestId,
      spec: result.spec,
      usedFallback: result.usedFallback,
      warning: result.warning,
    });
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/strategy/run/stream
 */
router.post("/strategy/run/stream", async (req, res, next) => {
  try {
    const brief = userBriefSchema.parse(req.body);
    const debugTokens = req.query.debugTokens === "true";
    initSseResponse(res);

    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(
      req,
      res,
      abortController
    );

    const send = (ev: AgentsV2StreamEvent) => writeSse(res, ev);

    try {
      await streamStrategyPipeline({
        brief,
        send,
        signal: abortController.signal,
        debugTokens,
      });
      if (!res.writableEnded) res.end();
    } catch (e) {
      const aborted =
        abortController.signal.aborted ||
        (e instanceof Error &&
          (e.name === "AbortError" || /aborted/i.test(e.message)));
      if (!aborted && !res.writableEnded) {
        const message = e instanceof Error ? e.message : "Stream failed";
        send({
          type: "error",
          requestId: "unknown",
          timestamp: new Date().toISOString(),
          message,
        });
        res.end();
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      unbindAbort();
    }
  } catch (e) {
    if (!res.headersSent) {
      next(e);
    } else if (!res.writableEnded) {
      writeSse(res, {
        type: "error",
        requestId: "unknown",
        timestamp: new Date().toISOString(),
        message: e instanceof Error ? e.message : "Invalid request",
      });
      res.end();
    }
  }
});

router.use("/layout", legacyGridAgentsV2Router);
router.use("/compile", legacyGridAgentsV2Router);
router.use("/pipeline/plan", legacyGridAgentsV2Router);

/**
 * POST /api/agents-v2/pipeline/compile/run
 */
router.post("/pipeline/compile/run", async (req, res, next) => {
  try {
    const brief = userBriefSchema.parse(req.body);
    const result = await runPipelineCompileFromBrief(brief);
    res.json(result);
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/pipeline/compile/run/stream
 */
router.post("/pipeline/compile/run/stream", async (req, res, next) => {
  try {
    const brief = userBriefSchema.parse(req.body);
    const debugTokens = req.query.debugTokens === "true";
    initSseResponse(res);
    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(req, res, abortController);
    const send = (ev: AgentsV2StreamEvent) => writeSse(res, ev);
    try {
      await streamFullCompilePipeline({
        brief,
        send,
        signal: abortController.signal,
        debugTokens,
      });
      if (!res.writableEnded) res.end();
    } finally {
      unbindAbort();
    }
  } catch (e) {
    next(e);
  }
});

export default router;
