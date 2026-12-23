import { Router } from "express";
import { z } from "zod";
import {
  bindSseClientDisconnectAbort,
  initSseResponse,
  writeSse,
} from "../../../../lib/sse";
import type { AgentsV2StreamEvent } from "../../shared/events/pipeline.events";
import { eventTimestamp } from "../../shared/events/pipeline.events";
import {
  approveAndDesignFromStrategySession,
  designOnlyFromStrategySession,
} from "../../designAgent/session/designFromStrategySession";
import {
  compileFromStrategySession,
  finalizeStrategySession,
  getStrategySessionOrThrow,
  runStrategyFullFlowStream,
  runStrategySessionMessageStream,
  startStrategySession,
  strategySessionStatus,
} from "../session/strategyInterview.service";
import type { StartStrategySessionInput } from "../session/strategySession.types";

const router = Router();

const startBodySchema = z.object({
  topic: z.string().optional(),
  message: z.string().optional(),
  audience: z.string().optional(),
  tone: z.string().optional(),
  bullets: z.array(z.string()).optional(),
  canvasPreset: z.unknown().optional(),
});

const messageBodySchema = z.object({
  message: z.string().min(1),
});

const fullFlowBodySchema = startBodySchema.extend({
  messages: z.array(z.string().min(1)).min(1),
  autoFinalize: z.boolean().optional(),
});

/**
 * POST /api/agents-v2/strategy/session/run/stream
 *
 * Single SSE: start session → all chat turns → lock → final blueprint/spec.
 * Query: ?compile=true to continue into post-design compile on the same stream.
 */
router.post("/session/run/stream", async (req, res, next) => {
  try {
    const body = fullFlowBodySchema.parse(req.body);
    const compile = req.query.compile === "true";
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
      await runStrategyFullFlowStream({
        input: body,
        send,
        signal: abortController.signal,
        debugTokens,
        compile,
      });
      if (!res.writableEnded) res.end();
    } catch (e) {
      const aborted =
        abortController.signal.aborted ||
        (e instanceof Error &&
          (e.name === "AbortError" || /aborted/i.test(e.message)));
      if (!aborted && !res.writableEnded) {
        send({
          type: "error",
          requestId: "flow",
          timestamp: eventTimestamp(),
          message: e instanceof Error ? e.message : "Full flow stream failed",
        });
        res.end();
      }
    } finally {
      unbindAbort();
    }
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/strategy/session/start
 */
router.post("/session/start", (req, res, next) => {
  try {
    const body = startBodySchema.parse(req.body) as StartStrategySessionInput;
    const { session } = startStrategySession(body);
    res.json({
      sessionId: session.sessionId,
      topic: session.userBrief.topic,
      status: session.status,
      intentRoute: session.intentRoute,
    });
  } catch (e) {
    next(e);
  }
});

/**
 * GET /api/agents-v2/strategy/session/:sessionId
 */
router.get("/session/:sessionId", (req, res, next) => {
  try {
    res.json(strategySessionStatus(req.params.sessionId));
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/strategy/session/:sessionId/message/stream
 */
router.post("/session/:sessionId/message/stream", async (req, res, next) => {
  try {
    const { message } = messageBodySchema.parse(req.body);
    const sessionId = req.params.sessionId;
    getStrategySessionOrThrow(sessionId);

    initSseResponse(res);
    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(
      req,
      res,
      abortController
    );

    const send = (ev: AgentsV2StreamEvent) => writeSse(res, ev);

    send({
      type: "strategy.session.started",
      requestId: sessionId,
      timestamp: eventTimestamp(),
      sessionId,
      topic: getStrategySessionOrThrow(sessionId).userBrief.topic,
    });

    try {
      await runStrategySessionMessageStream({
        sessionId,
        message,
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
        send({
          type: "error",
          requestId: sessionId,
          timestamp: eventTimestamp(),
          message: e instanceof Error ? e.message : "Stream failed",
        });
        res.end();
      }
    } finally {
      unbindAbort();
    }
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/strategy/session/:sessionId/finalize
 */
router.post("/session/:sessionId/finalize", (req, res, next) => {
  try {
    const result = finalizeStrategySession(req.params.sessionId);
    res.json(result);
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/strategy/session/:sessionId/approve-and-design/stream
 * Finalize lock + run Agent 2 design creation (SSE).
 */
router.post(
  "/session/:sessionId/approve-and-design/stream",
  async (req, res, next) => {
    try {
      const sessionId = req.params.sessionId;
      getStrategySessionOrThrow(sessionId);

      initSseResponse(res);
      const abortController = new AbortController();
      const unbindAbort = bindSseClientDisconnectAbort(
        req,
        res,
        abortController
      );
      const send = (ev: AgentsV2StreamEvent) => writeSse(res, ev);

      try {
        await approveAndDesignFromStrategySession({
          sessionId,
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
          send({
            type: "error",
            requestId: sessionId,
            timestamp: eventTimestamp(),
            message:
              e instanceof Error ? e.message : "Approve and design failed",
          });
          res.end();
        }
      } finally {
        unbindAbort();
      }
    } catch (e) {
      next(e);
    }
  }
);

/**
 * POST /api/agents-v2/strategy/session/:sessionId/design/stream
 * Re-run Agent 2 on an already-locked session.
 */
router.post("/session/:sessionId/design/stream", async (req, res, next) => {
  try {
    const sessionId = req.params.sessionId;
    getStrategySessionOrThrow(sessionId);

    initSseResponse(res);
    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(
      req,
      res,
      abortController
    );
    const send = (ev: AgentsV2StreamEvent) => writeSse(res, ev);

    try {
      await designOnlyFromStrategySession({
        sessionId,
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
        send({
          type: "error",
          requestId: sessionId,
          timestamp: eventTimestamp(),
          message: e instanceof Error ? e.message : "Design stream failed",
        });
        res.end();
      }
    } finally {
      unbindAbort();
    }
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/agents-v2/strategy/session/:sessionId/compile/stream
 * Lock blueprint (if needed) and run post-design compile with locked strategy.
 */
router.post("/session/:sessionId/compile/stream", async (req, res, next) => {
  try {
    const sessionId = req.params.sessionId;
    const debugTokens = req.query.debugTokens === "true";
    getStrategySessionOrThrow(sessionId);

    initSseResponse(res);
    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(
      req,
      res,
      abortController
    );
    const send = (ev: AgentsV2StreamEvent) => writeSse(res, ev);

    try {
      await compileFromStrategySession({
        sessionId,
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
        send({
          type: "error",
          requestId: sessionId,
          timestamp: eventTimestamp(),
          message: e instanceof Error ? e.message : "Compile stream failed",
        });
        res.end();
      }
    } finally {
      unbindAbort();
    }
  } catch (e) {
    next(e);
  }
});

export default router;
