import type { Worker } from "bullmq";
import { runContentRepurposeAnalysis } from "./contentRepurpose.ingestion";
import {
  createRepurposeAnalyzeWorker,
  isRepurposeAnalyzeQueueEnabled,
} from "./contentRepurpose.queue";

let embeddedWorker: Worker | null = null;

/**
 * Processes BullMQ analyze jobs in the API process (dev-friendly).
 * Safe alongside a standalone `npm run worker:repurpose` — BullMQ delivers each job once.
 */
export function startEmbeddedRepurposeAnalyzeWorker(): void {
  if (!isRepurposeAnalyzeQueueEnabled()) return;
  if (embeddedWorker) return;

  embeddedWorker = createRepurposeAnalyzeWorker(async (job) => {
    const { sessionId, sourceType } = job.data;
    console.info(
      `[contentRepurpose embedded-worker] job ${job.id} started (${sourceType})`
    );
    await runContentRepurposeAnalysis(sessionId);
    console.info(`[contentRepurpose embedded-worker] job ${job.id} completed`);
  });

  embeddedWorker.on("failed", (job, err) => {
    console.error(`[contentRepurpose embedded-worker] job ${job?.id} failed`, err);
  });

  console.info("[contentRepurpose] embedded analyze worker started (BullMQ)");
}

export async function stopEmbeddedRepurposeAnalyzeWorker(): Promise<void> {
  if (!embeddedWorker) return;
  await embeddedWorker.close();
  embeddedWorker = null;
}
