import { config } from "../shared/config";
import { syncSchemaOnBoot } from "../shared/database/syncSchemaOnBoot";
import { initializeLangSmith } from "../shared/observability/langsmith";
import { runContentRepurposeAnalysis } from "../modules/contentRepurpose/contentRepurpose.ingestion";
import {
  createRepurposeAnalyzeWorker,
  isRepurposeAnalyzeQueueEnabled,
} from "../modules/contentRepurpose/contentRepurpose.queue";
import { recoverStaleRepurposeAnalyzingSessions } from "../modules/contentRepurpose/contentRepurpose.staleRecovery";

syncSchemaOnBoot();
initializeLangSmith();

async function main(): Promise<void> {
  if (!isRepurposeAnalyzeQueueEnabled()) {
    console.error(
      "[contentRepurpose worker] Queue disabled. Set REDIS_URL and CONTENT_REPURPOSE_QUEUE_ENABLED=true."
    );
    process.exit(1);
  }

  await recoverStaleRepurposeAnalyzingSessions();

  const worker = createRepurposeAnalyzeWorker(async (job) => {
    const { sessionId, sourceType } = job.data;
    console.info(
      `[contentRepurpose worker] job ${job.id} started (${sourceType}, attempt ${job.attemptsMade + 1})`
    );
    await runContentRepurposeAnalysis(sessionId);
    console.info(`[contentRepurpose worker] job ${job.id} completed`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[contentRepurpose worker] job ${job?.id} failed`, err);
  });

  const staleIntervalMinutes = Math.max(config.contentRepurpose.staleAnalyzingMinutes, 15);
  setInterval(
    () => {
      void recoverStaleRepurposeAnalyzingSessions();
    },
    staleIntervalMinutes * 60 * 1000
  ).unref();

  console.info(
    `[contentRepurpose worker] listening (concurrency=${config.contentRepurpose.workerConcurrency})`
  );
}

void main();
