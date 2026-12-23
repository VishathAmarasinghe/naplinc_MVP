import { Router } from "express";
import {
  bindSseClientDisconnectAbort,
  initSseResponse,
  writeSse,
} from "../../../lib/sse";
import type { BodyComposerStreamEvent } from "./bodyComposer.events";
import { bodyComposerRunInputSchema } from "./schemas/postDesignSpec.schema";
import { runBodyComposer } from "./runBodyComposer";
import { streamBodyComposer } from "./streamBodyComposer";

const router = Router();

router.post("/run", async (req, res, next) => {
  try {
    const input = bodyComposerRunInputSchema.parse(req.body);
    const result = await runBodyComposer(input);
    res.json(result);
  } catch (e) {
    next(e);
  }
});

router.post("/run/stream", async (req, res, next) => {
  try {
    const input = bodyComposerRunInputSchema.parse(req.body);
    initSseResponse(res);
    const abortController = new AbortController();
    const unbindAbort = bindSseClientDisconnectAbort(
      req,
      res,
      abortController
    );
    const send = (ev: BodyComposerStreamEvent) => writeSse(res, ev);

    try {
      await streamBodyComposer({
        input,
        send,
        signal: abortController.signal,
      });
      if (!res.writableEnded) res.end();
    } finally {
      unbindAbort();
    }
  } catch (e) {
    if (!res.headersSent) next(e);
    else if (!res.writableEnded) res.end();
  }
});

export default router;
