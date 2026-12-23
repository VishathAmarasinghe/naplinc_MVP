import { Router } from "express";
import {
  bindSseClientDisconnectAbort,
  initSseResponse,
  writeSse,
} from "../../../lib/sse";
import { normalizeStrategistHandoffInput } from "../contentStrategist/lib/handoffNormalize";
import { validateAndFixHandoffIconSemantics } from "../contentStrategist/lib/validateHandoffIcons";
import { strategistHandoffSchema } from "../contentStrategist/schemas/strategistHandoff.schema";
import { compileHandoffToLayoutDocument } from "./lib/compileHandoffToLayout";
import { layoutDocumentSchema } from "./schemas/layoutDocument.schema";
import type { LayoutCompilerStreamEvent } from "./layoutCompiler.events";
import { layoutCompilerRunInputSchema } from "./schemas/layoutCompilerInput.schema";
import { runLayoutCompiler } from "./runLayoutCompiler";
import { streamLlmStepwiseLayoutCompiler } from "./streamLlmStepwiseLayoutCompiler";

const router = Router();

function parseHandoffBody(body: unknown) {
  const { handoff: raw } = layoutCompilerRunInputSchema.parse(body);
  return strategistHandoffSchema.parse(normalizeStrategistHandoffInput(raw));
}

/**
 * POST /api/layout-compiler/compile
 * Deterministic one-shot compile (no LLM) — for tests and emergency use.
 */
router.post("/compile", async (req, res, next) => {
  try {
    let handoff = parseHandoffBody(req.body);
    const iconValidation = await validateAndFixHandoffIconSemantics(handoff);
    if (!iconValidation.ok) {
      res.status(400).json({ error: iconValidation.errors.join("; ") });
      return;
    }
    handoff = iconValidation.handoff;
    const layoutDocument = compileHandoffToLayoutDocument(handoff);
    const parsed = layoutDocumentSchema.parse(layoutDocument);
    const sectionIds = handoff.sections.map((s) => s.id).join(" → ");
    res.json({
      layoutDocument: parsed,
      chatSummary: `Deterministic compile for "${handoff.title}" (${sectionIds}).`,
      usedFallback: false,
      mode: "deterministic",
    });
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/layout-compiler/run
 * LLM stepwise compile (one agent episode per layout part).
 */
router.post("/run", async (req, res, next) => {
  try {
    const input = layoutCompilerRunInputSchema.parse(req.body);
    const result = await runLayoutCompiler(input);
    res.json({
      layoutDocument: result.layoutDocument,
      chatSummary: result.chatSummary,
      warning: result.warning,
      usedFallback: result.usedFallback,
      mode: result.mode,
      fallbackPartIds: result.fallbackPartIds,
    });
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/layout-compiler/run/stream
 * LLM stepwise compile with SSE (scaffold → parts → layout_complete).
 */
router.post("/run/stream", async (req, res, next) => {
  try {
    const input = layoutCompilerRunInputSchema.parse(req.body);
    initSseResponse(res);

    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(req, res, abortController);

    const send = (ev: LayoutCompilerStreamEvent) => writeSse(res, ev);

    try {
      await streamLlmStepwiseLayoutCompiler({
        input,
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
