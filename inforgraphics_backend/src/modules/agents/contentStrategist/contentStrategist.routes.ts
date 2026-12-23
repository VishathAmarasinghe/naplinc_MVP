import { Router } from "express";
import {
  bindSseClientDisconnectAbort,
  initSseResponse,
  writeSse,
} from "../../../lib/sse";
import type { ContentStrategistStreamEvent } from "./contentStrategist.events";
import { userBriefSchema } from "./schemas/strategistHandoff.schema";
import { runContentStrategist } from "./runContentStrategist";
import { streamContentStrategist } from "./streamContentStrategist";

const router = Router();

/**
 * POST /api/content-strategist/run
 * Body: { topic, audience?, tone?, bullets?, canvasPreset? }
 */
router.post("/run", async (req, res, next) => {
  try {
    const brief = userBriefSchema.parse(req.body);
    const result = await runContentStrategist(brief);
    res.json({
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

/**
 * POST /api/content-strategist/run/stream
 * Server-Sent Events: tool calls, assistant tokens, final handoff.
 */
router.post("/run/stream", async (req, res, next) => {
  try {
    const brief = userBriefSchema.parse(req.body);
    initSseResponse(res);

    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(req, res, abortController);

    const send = (ev: ContentStrategistStreamEvent) => writeSse(res, ev);

    try {
      await streamContentStrategist({
        brief,
        send,
        signal: abortController.signal,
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
          runId: "unknown",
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
        runId: "unknown",
        timestamp: new Date().toISOString(),
        message: e instanceof Error ? e.message : "Invalid request",
      });
      res.end();
    }
  }
});

export default router;
